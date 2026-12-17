export function pageThreadPath(thread,layout){
 const {from,cp1,cp2,to}=thread,startY=Math.min(from[1],(-layout.top-2)/layout.scale);
 if(thread.straight)return `M ${from[0]} ${startY} L ${to.join(' ')}`;
 const span=from[1]-startY,bend=Math.min(60,span*.2),slope=(cp1[0]-from[0])/(cp1[1]-from[1]);
 return `M ${from[0]} ${startY} C ${from[0]} ${startY+span*.4} ${from[0]-slope*bend} ${from[1]-bend} ${from.join(' ')} C ${cp1.join(' ')} ${cp2.join(' ')} ${to.join(' ')}`;
}
