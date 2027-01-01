#!/usr/bin/env python3
"""Bake walk/run/fight clips into the 49-bone boss rig. Run in repo root: python3 animate49.py OUTDIR"""
import json,struct,sys,os,numpy as np
FPS=30
def qm(a,b):
    x1,y1,z1,w1=a;x2,y2,z2,w2=b
    return np.array([w1*x2+x1*w2+y1*z2-z1*y2,w1*y2-x1*z2+y1*w2+z1*x2,w1*z2+x1*y2-y1*x2+z1*w2,w1*w2-x1*x2-y1*y2-z1*z2])
def qc(q):return np.array([-q[0],-q[1],-q[2],q[3]])
def rv(q,v):return qm(qm(q,[*v,0]),qc(q))[:3]
def unit(v):return v/(np.linalg.norm(v)+1e-9)
def aa(axis,deg):
    h=np.radians(deg)/2;return np.array([*(unit(axis)*np.sin(h)),np.cos(h)])
def arc(a,b):
    a,b=unit(a),unit(b);q=np.array([*np.cross(a,b),1+a.dot(b)]);return unit(q)
def sm(x):x=min(1,max(0,x));return x*x*(3-2*x)
IDQ=np.array([0,0,0,1.])

class Rig:
    def __init__(s,path):
        b=open(path,'rb').read();n=struct.unpack_from('<I',b,12)[0]
        s.j=json.loads(b[20:20+n]);s.bin=bytearray(b[28+n:]);N=s.N=s.j['nodes']
        s.par={c:i for i,x in enumerate(N) for c in x.get('children',[])};s.W={}
        for i in range(len(N)):s.world(i)
        s.joints=s.j['skins'][0]['joints'];assert len(s.joints)==49,path
        s.id={N[i]['name']:i for i in s.joints}
        s.order=sorted(s.joints,key=s.depth)
        p=lambda n:s.W[s.id[n]][0]
        s.U=np.array([0,1.,0])
        f=(p('LeftToeBase')-p('LeftFoot'))+(p('RightToeBase')-p('RightFoot'));f[1]=0;s.F=unit(f)
        s.X=np.cross(s.U,s.F)  # +pitch about X tips the top forward
        s.side={k:np.sign((p(k+'UpLeg')-p('Hips')).dot(s.X)) for k in('Left','Right')}
    def depth(s,i):
        d=0
        while i in s.par:i=s.par[i];d+=1
        return d
    def world(s,i):
        if i not in s.W:
            x=s.N[i];t=np.array(x.get('translation',[0,0,0]),float);q=np.array(x.get('rotation',[0,0,0,1]),float);c=np.array(x.get('scale',[1,1,1]),float)
            if i in s.par:
                pp,pq,ps=s.world(s.par[i]);s.W[i]=(pp+rv(pq,ps*t),qm(pq,q),ps*c)
            else:s.W[i]=(t,q,c)
        return s.W[i]

    def solve(s,pose):
        """pose: bone->(pitch,roll,yaw) deg, plus hips=(fwd,up,side), footL/footR=(fwd,up,toe_pitch)."""
        G={};P={};local={}
        move=np.zeros(3)
        h=pose.get('hips',(0,0,0));move=s.F*h[0]+s.U*h[1]+s.X*h[2]
        for i in s.order:
            n=s.N[i]['name'];pi=s.par.get(i);Gp=G.get(pi,IDQ)
            pos=s.W[i][0]+move if n=='Hips' else P[pi]+rv(G.get(pi,IDQ),s.W[i][0]-s.W[pi][0])
            P[i]=pos
            r=pose.get(n,(0,0,0));side=s.side['Left'] if n.startswith('Left') else s.side['Right'] if n.startswith('Right') else 1
            D=qm(aa(s.U,r[2]),qm(aa(s.F,-r[1]*side),aa(s.X,r[0])))
            G[i]=qm(Gp,D)
            for k in('Left','Right'):
                foot=pose.get('footL' if k=='Left' else 'footR',(0,0,0))
                hip,knee,ank=[s.id[k+x] for x in('UpLeg','Leg','Foot')]
                if n==k+'UpLeg':
                    T=s.W[ank][0]+s.F*foot[0]+s.U*foot[1]
                    a=s.W[knee][0]-s.W[hip][0];b=s.W[ank][0]-s.W[knee][0];la,lb=np.linalg.norm(a),np.linalg.norm(b)
                    v=T-pos;d=min(max(np.linalg.norm(v),abs(la-lb)+1e-3),(la+lb)*.999);u=unit(v)
                    x=(la*la-lb*lb+d*d)/(2*d);bend=unit(s.F-u*u.dot(s.F));K=pos+u*x+bend*np.sqrt(max(la*la-x*x,0))
                    G[i]=arc(a,K-pos);s.leg=(arc(b,pos+u*d-K),)
                elif n==k+'Leg':G[i]=s.leg[0]
                elif n==k+'Foot':G[i]=aa(s.X,foot[2])
        for i in s.order:
            pi=s.par.get(i);pw=qm(G[pi],s.W[pi][1]) if pi in G else (s.W[pi][1] if pi is not None else IDQ)
            local[i]=unit(qm(qc(pw),qm(G[i],s.W[i][1])))
        hid=s.id['Hips'];pp,pq,ps=s.W[s.par[hid]] if hid in s.par else (np.zeros(3),IDQ,np.ones(3))
        tr=rv(qc(pq),s.W[hid][0]+move-pp)/ps
        s.P=P
        return local,tr

def arms(sw_l,sw_r,elbow_l,elbow_r,out=0,curl=0):
    d={'LeftArm':(sw_l,out,0),'RightArm':(sw_r,out,0),'LeftForeArm':(-elbow_l,0,0),'RightForeArm':(-elbow_r,0,0)}
    for k in('Left','Right'):
        for i in range(1,5):
            d[f'{k}Digit{i}A']=(-curl,0,0);d[f'{k}Digit{i}B']=(-curl,0,0)
    return d
def tail(ph,amp,lift=0):
    return {n:(lift,0,amp*np.sin(ph-i*.8)) for i,n in enumerate(('Tail1','Tail2','Tail3','TailTip'))}

def gait(T,stance,half,lift,lean,bob,armA,elbow,drop):
    def f(t):
        u=(t/T)%1;w=2*np.pi*u
        def foot(p):
            p%=1
            if p<stance:return (half*(1-2*p/stance),0,0)      # constant speed: no sliding
            x=(p-stance)/(1-stance);m=-2*half*(1-stance)/stance
            z=(2*x**3-3*x*x+1)*-half+(x**3-2*x*x+x)*m+(-2*x**3+3*x*x)*half+(x**3-x*x)*m
            return (z,lift*np.sin(np.pi*x)**2,28*np.sin(2*np.pi*x))
        flight=stance<.5
        y=-drop+(-bob if flight else bob)*np.cos(2*w-2*np.pi*stance)
        c=np.cos(w)  # left foot forward at u=0, so right arm forward
        d=arms(armA*c,-armA*c,elbow+10*max(0,-c),elbow+10*max(0,c),0,12)
        d.update(tail(w,14,8 if flight else 0))
        d.update({'hips':(0,y,.012*np.sin(w)*(0 if flight else 1)),'Hips':(lean*.4,0,-6*c),
          'Spine':(lean*.3,0,3*c),'Spine1':(lean*.3+1.5*np.cos(2*w),0,4*c),'Spine2':(0,0,4*c),
          'Neck':(-lean*.5,0,-3*c),'Head':(-lean*.4,0,-2*c),
          'footL':foot(u),'footR':foot(u+.5)})
        return d
    return f,(2*half)/(stance*T)

def keys(T,ks):
    """ease between (fraction,pose) keys"""
    names=sorted({n for _,p in ks for n in p})
    def f(t):
        u=t/T
        for (a,p),(b,q) in zip(ks,ks[1:]):
            if u<=b:break
        e=sm((u-a)/(b-a))
        return {n:tuple(np.array(p.get(n,(0,0,0)),float)*(1-e)+np.array(q.get(n,(0,0,0)),float)*e) for n in names}
    return f
def pose(arm,hips=(0,0,0),spine=0,twist=0,head=0,jaw=0,fl=0,fr=0,hp=0,tl=0):
    d=arms(*arm)
    d.update({'hips':hips,'Hips':(hp,0,twist*.3),'Spine':(spine*.35,0,twist*.25),'Spine1':(spine*.35,0,twist*.25),
      'Spine2':(spine*.3,0,twist*.2),'Neck':(head*.4,0,-twist*.3),'Head':(head*.6,0,-twist*.3),'Jaw':(jaw,0,0),
      'footL':(fl,0,0),'footR':(fr,0,0)});d.update(tail(0,0,tl));return d

def clips(dur):
    rest=pose((0,0,15,15,0,8),(0,-.012,0))
    def idle(t):
        w=2*np.pi*t/dur['Idle'];b=np.sin(w)
        d=arms(3*b,-3*b,15+3*b,15-3*b,2*b,8+4*b);d.update(tail(w,12))
        d.update({'hips':(0,-.014+.005*b,.006*np.sin(w)),'Spine':(1.2*b,0,0),'Spine2':(1.8*b,0,0),
          'Neck':(-1*b,0,3*np.sin(w)),'Head':(-1.5*b,0,5*np.sin(w)),'Jaw':(3+2*b,0,0),'Crest':(2*b,0,0)})
        return d
    walk,ws=gait(dur['Walk'],.62,.10,.055,8,.010,24,18,.022)
    run,rs=gait(dur['Run'],.36,.13,.10,22,.022,50,60,.035)
    attack=keys(dur['Attack'],[(0,rest),
      (.34,pose((20,60,40,80,25,0),(-.04,-.03,0),-8,35,0,8,.03,-.06)),      # wind up
      (.48,pose((30,-100,40,10,10,35),(.08,-.05,0),22,-40,-8,28,.11,-.06)), # strike
      (.64,pose((20,-55,35,30,5,30),(.08,-.06,0),26,-48,0,18,.11,-.06)),
      (1,rest)])
    slam=keys(dur['HeavySlam'],[(0,rest),
      (.22,pose((-40,-40,40,40,30,10),(0,-.06,0),15,0,5,5,.02,-.05)),
      (.46,pose((-165,-165,45,45,15,10),(-.03,.015,0),-22,0,-15,35,.02,-.05,tl=-10)),
      (.57,pose((-55,-55,8,8,0,40),(.07,-.11,0),48,0,-10,40,.08,-.07,8,18)),
      (.76,pose((-50,-50,12,12,0,40),(.07,-.12,0),50,0,-6,20,.08,-.07,8,18)),
      (1,rest)])
    hit=keys(dur['Hit'],[(0,rest),(.25,pose((25,15,35,30,30,0),(-.06,-.025,0),-24,18,-18,25,0,-.07)),
      (.6,pose((12,8,25,20,12,5),(-.035,-.03,0),-9,8,-6,10,0,-.07)),(1,rest)])
    roar=keys(dur['Roar'],[(0,rest),(.2,pose((15,15,60,60,10,30),(0,-.07,0),28,0,15,0,.05,-.05)),
      (.38,pose((25,25,70,70,60,-10),(.02,-.02,0),-20,6,-30,45,.05,-.05,tl=-15)),
      (.52,pose((25,25,65,65,66,-10),(.02,-.025,0),-18,-6,-28,50,.05,-.05,tl=-15)),
      (.68,pose((25,25,70,70,60,-10),(.02,-.02,0),-20,6,-30,45,.05,-.05,tl=-15)),(1,rest)])
    death=keys(dur['Death'],[(0,rest),(.15,pose((30,20,30,30,35,0),(-.05,-.03,0),-25,15,-25,35,0,-.08)),
      (.45,pose((-10,-5,25,25,10,20),(0,-.24,0),18,0,20,20,0,-.10)),
      (.75,pose((-80,-70,30,35,25,25),(.16,-.36,0),14,8,-5,25,-.04,-.14,72,25)),
      (.84,pose((-85,-75,25,30,28,20),(.17,-.38,0),6,8,5,15,-.04,-.14,78,10)),
      (1,pose((-85,-75,25,30,28,20),(.17,-.38,0),8,8,10,12,-.04,-.14,78,8))])
    return {'Idle':idle,'Walk':walk,'Run':run,'Attack':attack,'HeavySlam':slam,'Hit':hit,'Roar':roar,'Death':death},(ws,rs)

DEFAULT={'Idle':3.0,'Walk':1.1,'Run':.64,'Attack':1.1,'HeavySlam':1.7,'Hit':.45,'Roar':2.0,'Death':2.4}

def bake(src,dst):
    r=Rig(src);j=r.j
    dur=dict(DEFAULT)
    for a in j.get('animations',[]):  # keep existing lengths so combat timing still matches
        if a.get('name') in dur:dur[a['name']]=max(j['accessors'][s['input']]['max'][0] for s in a['samplers'])
    def add(arr,typ,minmax=False):
        arr=np.asarray(arr,np.float32)
        while len(r.bin)%4:r.bin.append(0)
        off=len(r.bin);r.bin.extend(arr.tobytes())
        j['bufferViews'].append({'buffer':0,'byteOffset':off,'byteLength':arr.nbytes})
        a={'bufferView':len(j['bufferViews'])-1,'componentType':5126,'count':len(arr),'type':typ}
        if minmax:a['min']=[float(arr.min())];a['max']=[float(arr.max())]
        j['accessors'].append(a);return len(j['accessors'])-1
    funcs,speeds=clips(dur);anims=[]
    for name,f in funcs.items():
        n=int(round(dur[name]*FPS))+1;times=np.linspace(0,dur[name],n)
        rot={i:[] for i in r.joints};tr=[]
        for t in times:
            loc,h=r.solve(f(t));tr.append(h)
            for i in r.joints:
                q=loc[i]
                if rot[i] and q.dot(rot[i][-1])<0:q=-q
                rot[i].append(q)
        ti=add(times,'SCALAR',True);sam=[];ch=[]
        for node,path,data,typ in [(i,'rotation',rot[i],'VEC4') for i in r.joints]+[(r.id['Hips'],'translation',tr,'VEC3')]:
            sam.append({'input':ti,'output':add(data,typ),'interpolation':'LINEAR'})
            ch.append({'sampler':len(sam)-1,'target':{'node':node,'path':path}})
        anims.append({'name':name,'samplers':sam,'channels':ch})
    j['animations']=anims
    while len(r.bin)%4:r.bin.append(0)
    j['buffers'][0]['byteLength']=len(r.bin)
    js=json.dumps(j,separators=(',',':')).encode();js+=b' '*(-len(js)%4)
    with open(dst,'wb') as o:
        o.write(struct.pack('<III',0x46546C67,2,28+len(js)+len(r.bin))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(r.bin),0x004E4942)+r.bin)
    print(os.path.basename(dst),'walk %.2f run %.2f units/s'%speeds)

if __name__=='__main__':
    out=sys.argv[1] if len(sys.argv)>1 else 'animated';os.makedirs(out,exist_ok=True)
    for m in('boss','lava-golem','swamp-brute','frost-wyvern'):
        bake(f'assets/models/{m}.glb',f'{out}/{m}.glb')
