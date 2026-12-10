import logging
import os
import queue
import threading
import time
import uuid

log=logging.getLogger("meowbot")


class Instance:
    def __init__(self,path):
        self.path=path
        self.handle=None

    def acquire(self):
        f=open(self.path,"a+b")
        try:
            if os.name=="nt":
                import msvcrt
                if f.tell()==0:
                    f.write(b"1")
                    f.flush()
                f.seek(0)
                msvcrt.locking(f.fileno(),msvcrt.LK_NBLCK,1)
            else:
                import fcntl
                fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except OSError as exc:
            f.close()
            raise RuntimeError("同一个数据目录已经有一个 MeowBot 在运行") from exc
        self.handle=f

    def close(self):
        if self.handle:
            self.handle.close()


class Runtime:
    def __init__(self,engine,dispatcher,port):
        self.engine,self.dispatcher,self.port=engine,dispatcher,port
        self.stop=threading.Event()
        self.threads=[]
        self.serial_status="未启用" if not port else "待连接"
        self.errors={}
        self.buttons=queue.Queue(maxsize=8)

    def spawn(self,name,target):
        t=threading.Thread(target=target,name="meowbot-"+name,daemon=True)
        t.start()
        self.threads.append(t)

    def loop(self,name,fn,seconds):
        while not self.stop.is_set():
            try:
                fn()
                self.errors.pop(name,None)
            except Exception as exc:
                self.errors[name]="暂时失败，将重试"
                log.warning("%s: %s",name,type(exc).__name__)
                self.stop.wait(30)
            self.stop.wait(seconds)

    def start(self):
        self.dispatcher.recover()
        for name,fn,seconds in (("打印",self.dispatcher.once,0.5),("提醒",self.engine.reminder_tick,1),("主动来信",self.engine.auto_tick,10)):
            self.spawn(name,lambda n=name,f=fn,s=seconds:self.loop(n,f,s))
        if self.port:
            self.spawn("serial",self.serial_loop)
            self.spawn("button",self.button_loop)

    def offer_line(self,line,at,last):
        if not is_button(line) or at-last<=0.6:
            return last
        try:
            self.buttons.put_nowait("button-"+uuid.uuid4().hex)
        except queue.Full:
            self.errors["实体按键"]="先前的来信还在处理，请稍后再按"
        return at

    def button_loop(self):
        while not self.stop.is_set():
            try:
                key=self.buttons.get(timeout=.5)
            except queue.Empty:
                continue
            try:
                self.engine.turn(key,"button")
            except Exception as exc:
                self.errors["实体按键"]=str(exc) if type(exc).__name__=="ModelError" else "此次来信失败，可再按一次"
            else:
                self.errors.pop("实体按键",None)
            finally:
                self.buttons.task_done()

    def serial_loop(self):
        try:
            import serial
        except ImportError:
            self.serial_status="缺少 pyserial"
            return
        last=0.
        while not self.stop.is_set():
            try:
                with serial.Serial(port=None,baudrate=115200,timeout=0.5) as device:
                    device.dtr=False
                    device.rts=False
                    device.port=self.port
                    device.open()
                    self.serial_status="已连接 "+self.port
                    while not self.stop.is_set():
                        line=device.read_until(b"\n",size=180).decode("utf-8",errors="replace").strip()
                        last=self.offer_line(line,time.monotonic(),last)
            except (OSError,serial.SerialException):
                self.serial_status="等待 "+self.port+"，请关闭其他串口监视器"
                self.stop.wait(3)

    def close(self):
        self.stop.set()
        for t in self.threads:
            t.join(timeout=70)


def is_button(line):
    return line in {"鱼鱼：我在！","鱼鱼: 我在!","PET_BUTTON","BUTTON_PRESS"}
