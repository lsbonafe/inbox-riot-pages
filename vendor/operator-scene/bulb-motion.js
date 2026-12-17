const STEP=1/240,G=9.81,STIFFNESS=1200,RADIAL_DAMPING=2*.75*Math.sqrt(STIFFNESS),TANGENTIAL_DAMPING=1.35,RETRACTED=.32;
export function createBulbMotion({length=2.6,reduced=false}={}){
 let full=length,target=false,x=0,y=RETRACTED,vx=0,vy=0,reel=RETRACTED-G/STIFFNESS,reelVelocity=0,tension=G,accumulator=0,quiet=0,time=0,phase='retracted',releaseCount=0;
 function targetRadius(){return target?full:RETRACTED}
 function park(){x=0;y=targetRadius();vx=vy=reelVelocity=0;reel=y-G/STIFFNESS;tension=G;phase=target?'settled':'retracted';quiet=0}
 function setTarget(on){
  on=!!on;if(on===target)return;target=on;quiet=0;
  if(reduced){park();return}
  if(on&&phase==='retracted'){x=.025;y=Math.sqrt(RETRACTED**2-x*x);vx=.38;vy=0;releaseCount++}
  phase=on?'dropping':'retracting';if(on)tension=0;
 }
 function configure(length){
  const scale=length/full;full=length;if(phase==='settled'||phase==='retracted')park();else{x*=scale;y*=scale;vx*=scale;vy*=scale;reel*=scale;reelVelocity*=scale}
 }
 function step(){
  if(phase==='retracted'||phase==='settled')return;time+=STEP;
  const r=Math.hypot(x,y),nx=x/r,ny=y/r,radial=vx*nx+vy*ny,oldReel=reel,goal=targetRadius()-G/STIFFNESS;
  if(target&&phase==='dropping'&&r<goal){
   // The spool runs freely until the available cord reaches its end stop.
   tension=0;x+=vx*STEP;y+=vy*STEP+.5*G*STEP*STEP;vy+=G*STEP;
   reel=Math.min(goal,Math.hypot(x,y));reelVelocity=(reel-oldReel)/STEP;
   if(reel>=goal){phase='swinging';reelVelocity=0}
   return;
  }
  if(target){
   reel=goal;reelVelocity=0;
  }else{
   const acceleration=Math.max(-10,Math.min(10,45*(goal-reel)-13*reelVelocity));reelVelocity=Math.max(-2.8,Math.min(2.8,reelVelocity+acceleration*STEP));
   reel=Math.max(goal,reel+reelVelocity*STEP);if(reel===goal)reelVelocity=0;
  }
  const extension=r-reel;tension=extension>0?Math.max(0,STIFFNESS*extension+RADIAL_DAMPING*(radial-reelVelocity)):0;
  const tx=vx-radial*nx,ty=vy-radial*ny;
  vx+=(-tension*nx-TANGENTIAL_DAMPING*tx)*STEP;vy+=(G-tension*ny-TANGENTIAL_DAMPING*ty)*STEP;x+=vx*STEP;y+=vy*STEP;
  if(target&&reel>=goal-1e-6)phase='swinging';
  const quietNow=Math.abs(x)<.0018&&Math.abs(y-targetRadius())<.001&&Math.hypot(vx,vy)<.006&&Math.abs(reel-goal)<.001;
  quiet=quietNow?quiet+STEP:0;if(quiet>.25)park();
 }
 function advance(dt){
  accumulator+=Math.max(0,Math.min(dt,.1));while(accumulator+1e-12>=STEP){step();accumulator-=STEP}return snapshot();
 }
 function snapshot(){return {x,y,vx,vy,reel,tension,phase,target,time,angle:Math.atan2(x,y),length:full,releaseCount,progress:Math.max(0,Math.min(1,(y-RETRACTED)/(full-RETRACTED)))}}
 return {setTarget,configure,advance,snapshot,park,resetClock(){accumulator=0}};
}
