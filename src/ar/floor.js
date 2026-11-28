import * as T from 'three';
const up=new T.Vector3(0,1,0),normal=new T.Vector3(),forward=new T.Vector3(),right=new T.Vector3();
const planeMatrix=new T.Matrix4(),inverse=new T.Matrix4(),point=new T.Vector3();
// Boundary points are in plane space. The ray hit must land inside the polygon.
function contains(polygon,x,z){
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const a=polygon[i],b=polygon[j];
    if((a.z>z)!==(b.z>z) && x<(b.x-a.x)*(z-a.z)/(b.z-a.z)+a.x)inside=!inside;
  }
  return inside;
}
export class Floor {
  constructor(){this.matrix=new T.Matrix4();this.valid=false;this.locked=false;this.label='Scan the floor';}
  async setup(session,space){
    this.space=space;this.locked=false;this.valid=false;this.source=null;
    this.localFloor=await session.requestReferenceSpace('local-floor').catch(()=>null);
    const viewer=await session.requestReferenceSpace('viewer');
    try{this.source=await session.requestHitTestSource({space:viewer});}catch{}
    this.label='Point down at the floor';
    if(!this.source&&!this.localFloor)throw Error('This device supplied neither floor hit tests nor floor space.');
  }
  update(frame,pose){
    if(this.locked)return;
    this.valid=false;
    const camera=pose.transform.position,m=pose.transform.matrix;
    const floor=this.localFloor && frame.getPose(this.localFloor,this.space);
    const hits=this.source && frame.getHitTestResults(this.source);
    let hit=null, measuredPlane=null;
    if(hits)for(const result of hits){
      const p=result.getPose(this.space);if(!p || p.emulatedPosition)continue;
      const pos=p.transform.position;
      if(p.transform.matrix[5]<.96 || camera.y-pos.y<.08 || Math.hypot(camera.x-pos.x,camera.z-pos.z)>3)continue;
      if(floor && !floor.emulatedPosition && Math.abs(pos.y-floor.transform.position.y)>.24)continue;
      let reject=false,match=null;
      if(frame.detectedPlanes)for(const plane of frame.detectedPlanes){
        const pp=frame.getPose(plane.planeSpace,this.space);if(!pp)continue;
        planeMatrix.fromArray(pp.transform.matrix);point.set(pos.x,pos.y,pos.z).applyMatrix4(inverse.copy(planeMatrix).invert());
        if(Math.abs(point.y)>.06 || !contains(plane.polygon,point.x,point.z))continue;
        if(plane.semanticLabel && plane.semanticLabel!=='floor'){reject=true;break;}
        if(planeMatrix.elements[5]>.96)match=pp;
      }
      if(!reject && (!hit || pos.y<hit.transform.position.y)){hit=p;measuredPlane=match;}
    }
    // With floor-space alone, intersect the actual view ray with its y=0 plane.
    let x,y,z;
    if(hit){
      ({x,y,z}=hit.transform.position);
      normal.fromArray((measuredPlane||hit).transform.matrix,4).normalize();
      this.label='Floor found';
    }else if(floor && !hits?.length){
      normal.fromArray(floor.transform.matrix,4).normalize();
      const pos=floor.transform.position;
      const denom=-(normal.x*m[8]+normal.y*m[9]+normal.z*m[10]);
      if(denom>=-.1)return;
      const dist=((pos.x-camera.x)*normal.x+(pos.y-camera.y)*normal.y+(pos.z-camera.z)*normal.z)/denom;
      if(dist<.1||dist>3)return;
      x=camera.x-dist*m[8];y=camera.y-dist*m[9];z=camera.z-dist*m[10];
      this.label='Floor-space estimate';
    }else return;
    forward.set(m[8],m[9],m[10]).projectOnPlane(normal);
    if(forward.lengthSq()<.015)return;
    forward.normalize();right.crossVectors(normal,forward).normalize();
    this.matrix.makeBasis(right,normal,forward).setPosition(x,y,z);this.valid=true;
  }
  lock(){this.locked=this.valid;return this.locked;}
  dispose(){this.source?.cancel();this.source=null;this.valid=false;this.locked=false;}
}
