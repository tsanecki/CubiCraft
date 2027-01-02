import { magicCornerFit } from './magic-corner.mjs';

// Reference cabinet is only used to generate the schematic library thumbnail.
// Real insertion always recomputes fit from cabinet.cornerContext.
export function magicCornerPreviewFit(model){
  const width=Math.max(model.minWidth,(model.minOuterWidth??0)-36)/10;
  const height=Math.max(72,model.minHeight/10+1), depth=model.minDepth/10+1;
  const body={left:-width/2,right:width/2,bottom:0,top:height,rear:-depth/2,front:depth/2};
  const edge=body.right+1.8-model.door/10;
  const hinge=model.mount==='pullout'?{}:{hinge:{kind:'parallel',angle:110,intrusion:.3}};
  const door={id:'door',type:'front',opening:model.mount==='pullout'?'pullout':'left',...hinge,left:edge,right:body.right+1.8,bottom:0,top:height};
  const blind={id:'blind',type:'front',opening:'fixed',left:body.left-1.8,right:edge-.2,bottom:0,top:height};
  const mirror=f=>({...f,left:-f.right,right:-f.left});
  const fronts=model.side==='right'?[door,blind]:[{...mirror(door),opening:door.opening==='left'?'right':'pullout'},mirror(blind)];
  const supports=[{rear:body.rear,front:body.front}];
  return magicCornerFit(model,{type:'cornerSystem',modelId:model.id,upperShelfHeight:'auto'},{body,fronts,post:null,outerWidth:width+3.6,upperSupports:supports,lowerSupports:supports});
}
