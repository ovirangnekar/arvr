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
    this.samples=0;this.lastY=NaN;this.space=space;this.locked=false;this.valid=false;this.source=null;

    const viewer=await session.requestReferenceSpace('viewer');
    try{this.source=await session.requestHitTestSource({space:viewer});}catch{}
    this.label='Point down at the floor';
    if(!this.source&&!session.enabledFeatures?.includes('plane-detection'))throw Error('Measured surface tracking is unavailable in this browser. Open Android Chrome in handheld mode.');
  }
  update(frame,pose){
    if(this.locked)return;
    this.valid=false;this.label="Scan a tile seam or a printed page on the floor";
    const camera=pose.transform.position,m=pose.transform.matrix;

    const hits=this.source && frame.getHitTestResults(this.source);
    let hit=null, measuredPlane=null;
    if(hits)for(const result of hits){
      const p=result.getPose(this.space);if(!p || p.emulatedPosition)continue;
      const pos=p.transform.position;
      if(p.transform.matrix[5]<.96 || camera.y-pos.y<.08 || Math.hypot(camera.x-pos.x,camera.z-pos.z)>3)continue;
      // local-floor may be estimated at the wrong elevation on handheld AR.
      // Explicit plane labels and visual confirmation take precedence.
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
    let x,y,z;
    if(hit){
      ({x,y,z}=hit.transform.position);
      normal.fromArray((measuredPlane||hit).transform.matrix,4).normalize();
    }else{
      // On plane-only devices intersect the viewer ray with a measured floor polygon.
      let nearest=Infinity;
      if(frame.detectedPlanes)for(const plane of frame.detectedPlanes){
        if(plane.semanticLabel!=='floor')continue;
        const pp=frame.getPose(plane.planeSpace,this.space);if(!pp||pp.emulatedPosition)continue;
        planeMatrix.fromArray(pp.transform.matrix);
        if(planeMatrix.elements[5]<.96)continue;
        const n=point.fromArray(pp.transform.matrix,4),pos=pp.transform.position;
        const denom=-(n.x*m[8]+n.y*m[9]+n.z*m[10]);if(denom>=-.12)continue;
        const dist=((pos.x-camera.x)*n.x+(pos.y-camera.y)*n.y+(pos.z-camera.z)*n.z)/denom;
        if(dist<.12||dist>3||dist>=nearest)continue;
        const px=camera.x-dist*m[8],py=camera.y-dist*m[9],pz=camera.z-dist*m[10];
        point.set(px,py,pz).applyMatrix4(inverse.copy(planeMatrix).invert());
        if(!contains(plane.polygon,point.x,point.z))continue;
        x=px;y=py;z=pz;nearest=dist;normal.fromArray(pp.transform.matrix,4).normalize();
      }
      if(!Number.isFinite(nearest)){this.samples=0;return;}
    }
    if(!this.samples||Math.abs(y-this.lastY)>.04){this.samples=1;this.lastY=y;}
    else{this.samples++;this.lastY+=(y-this.lastY)*.2;}
    this.label='Checking surface…';if(this.samples<6)return;
    y=this.lastY;this.label='Measured surface · confirm ring touches your floor';
    forward.set(m[8],m[9],m[10]).projectOnPlane(normal);
    // Looking straight down leaves almost no horizontal camera-back direction.
    // The bottom of the screen still gives the course a horizontal back axis.
    if(forward.lengthSq()<.015)forward.set(-m[4],-m[5],-m[6]).projectOnPlane(normal);
    forward.normalize();right.crossVectors(normal,forward).normalize();
    this.matrix.makeBasis(right,normal,forward).setPosition(x,y,z);this.valid=true;
  }
  lock(){this.locked=this.valid;return this.locked;}
  dispose(){this.source?.cancel();this.source=null;this.valid=false;this.locked=false;}
}
