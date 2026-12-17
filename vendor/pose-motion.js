export const typingPattern=[0,1,0,2,1,0,2,0];
export const isStill=pose=>pose?.kind==='sleep'&&!pose.animation;
export function poseFrame(pose,phase){
 if(isStill(pose))return 0;
 const frames=pose.animation?.pattern||typingPattern;
 return frames[((phase%frames.length)+frames.length)%frames.length];
}
