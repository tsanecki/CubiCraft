import { defaultCabinet, interiorBounds } from '../../src/project-data.mjs';
import { cornerSystemModel } from '../../src/corner-system-catalog.mjs';

export function testCabinet(id='trigon-2024-450-right', mounting='parallel') {
  const model=cornerSystemModel(id), right=model.side==='right';
  const cabinet=defaultCabinet();
  cabinet.dimensions={width:(model.minOuterWidth??model.referenceOuterWidth)/10,height:82,depth:60};
  cabinet.legHeight=10;
  cabinet.front.sizes=right?['*',model.door/10-.1]:[model.door/10-.1,'*'];
  const door={opening:right?'left':'right',hinge:{kind:mounting,angle:110,intrusion:1.5}};
  cabinet.frontBoards={'fronts/0':right?{opening:'fixed'}:door,'fronts/1':right?door:{opening:'fixed'}};
  if(mounting==='standard'){
    const thickness=model.family==='Trigon'?3.6:2.5;
    cabinet.bodyBoards={'body/post':{thickness}};
    cabinet.post={offset:'auto',depth:7,setback:0};
    if(model.family==='LeMans II'){
      const body=interiorBounds(cabinet), A=(model.openingRange[0]+4)/10;
      const edge=right?body.right-A:body.left+A;
      cabinet.post.offset=Number(((right?edge-thickness:edge)-body.left).toFixed(2));
    }
  }
  cabinet.interior.items=[{type:'cornerSystem',modelId:id,upperShelfHeight:'auto'}];
  return cabinet;
}
