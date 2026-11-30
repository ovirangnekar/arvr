import * as T from 'three';
import {Run,STEP,GAP,AR_GAP} from './game/rules.js';
import {Art,room,board} from './game/art.js';
import {Floor} from './ar/floor.js';
import {Synth} from './audio/synth.js';

const $=id=>document.getElementById(id), debug=new URLSearchParams(location.search).has('debug');
// The transparent renderer lets the live camera feed remain visible in AR.
const scene=new T.Scene(),root=new T.Group(),camera=new T.PerspectiveCamera(66,1,.04,60);
scene.add(root,camera);camera.rotation.order='YXZ';
let renderer;
try{renderer=new T.WebGLRenderer({alpha:true,antialias:false,powerPreference:'high-performance'});}
catch(e){$('status').textContent='WebGL 2 is unavailable. Enable hardware acceleration and reload.';throw e;}
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setClearColor(0x000000,0);
renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local');renderer.xr.setFramebufferScaleFactor(.85);
$('stage').prepend(renderer.domElement);
scene.add(new T.HemisphereLight(0xfff1dc,0xb2b6cc,2.1));
const light=new T.DirectionalLight(0xffe7bd,2);light.position.set(-4,7,2);scene.add(light);
const studio=room(scene),art=new Art(root,debug),floor=new Floor(),audio=new Synth(),game=new Run();
const menu=board(264,84),selector=board(28,20);menu.add(selector);selector.position.set(-.86,-.17,.015);
selector.userData.write('>');root.add(menu);
// Headsets without DOM overlays draw the result directly in each eye's viewport.
const deathLabel=board(360,80);
const deathView=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  uniforms:{label:{value:deathLabel.material.map}},depthTest:false,depthWrite:false,
  vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`uniform sampler2D label;varying vec2 v;
    void main(){vec2 edge=min(v,1.-v);vec2 labelUV=(v-.5)/vec2(.78,.22)+.5;
    vec3 color=vec3(.12,.09,.16);
    if(all(greaterThanEqual(labelUV,vec2(0.)))&&all(lessThanEqual(labelUV,vec2(1.))))color=texture2D(label,labelUV).rgb;
    if(min(edge.x,edge.y)<.015)color=vec3(1.,.20,.32);
    gl_FragColor=vec4(color,1.);}`
}));
deathView.visible=false;deathView.frustumCulled=false;deathView.renderOrder=999;scene.add(deathView);
function hideDeath(){
  $('death').hidden=true;deathView.visible=false;
}
function showDeath(){
  showMenu('','');
  const score='Score '+game.score;
  if(session&&!session.domOverlayState){
    deathLabel.userData.write('RUN OVER',game.message+' / '+score+' / Select to retry','#ff405b');
    deathView.visible=true;return;
  }
  $('deathReason').textContent=game.message;$('deathScore').textContent=score;
  $('leaveDeath').hidden=!session;$('death').hidden=false;$('retryDeath').focus();
}
const reticle=new T.Mesh(new T.RingGeometry(.13,.16,32),new T.MeshBasicMaterial({color:0xffbd42,side:T.DoubleSide}));
reticle.geometry.rotateX(-Math.PI/2);reticle.matrixAutoUpdate=false;scene.add(reticle);reticle.visible=false;
const grid=new T.GridHelper(12,24,0xf49f4a,0x55d4d0);root.add(grid);grid.position.z=-6;grid.visible=debug;
// The spectator camera draws to a pooled texture. Its view includes the animal;
// the first-person camera omits that layer. Neither captures a real bystander.
const observer=new T.PerspectiveCamera(47,1.6,.05,42);observer.layers.enable(3);
const target=new T.WebGLRenderTarget(240,150);
const pip=new T.Mesh(new T.PlaneGeometry(.36,.225),new T.MeshBasicMaterial({map:target.texture,depthTest:false,depthWrite:false,toneMapped:false}));
pip.renderOrder=50;scene.add(pip);
const vec=new T.Vector3(),eye=new T.Vector3(),local=new T.Vector3(),worldQuat=new T.Quaternion();
const previous=new T.Vector3(),inputHead=new T.Vector3(),sample=new T.Vector3(),headingVector=new T.Vector3();
const keys=new Set();let yaw=0,pitch=-.14,orbit=false,session=null,placing=false,waiting=false,tracked=true;
let bank=0,last=0,lastPip=-1,stableFrames=0,fps=0,fpsTime=0,uiAt=0,drag=null,xrHeading=0;
let menuKey='',wasXR=false,armStart=false,placeRequested=false;
const trackingSign=board(240,56);trackingSign.scale.setScalar(.55);scene.add(trackingSign);trackingSign.visible=false;let trackingText='';
function resize(){
  if(session)return;const w=$('stage').clientWidth,h=Math.max(1,$('stage').clientHeight);
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe($('stage'));resize();
function showMenu(title,subtitle){
  menu.visible=Boolean(title);
  if(title && menuKey!==title+subtitle){menu.userData.write(title,subtitle);menuKey=title+subtitle;}
}
function intro(){
  menu.position.set(0,1.55,-2);menu.rotation.set(0,0,0);
  showMenu('LANTERN RUN','MICA  /  START CROSSING');game.message='Guide Mica across traffic and water.';
}
intro();
$('retryDeath').onclick=()=>{retry();$('action').focus();};
$('leaveDeath').onclick=()=>session?.end();
function retry(){
  hideDeath();
  game.reset();bank=0;orbit=false;art.popTime=0;for(const p of art.particles)p.life=0;
  if(session){waiting=true;armStart=true;showMenu('TRY AGAIN','RETURN TO START');}
  else {yaw=0;pitch=-.14;game.begin();showMenu('','');}
}
function action(){
  // A single action handles taps, keyboard input, and XR controller selection.
  audio.unlock();
  if(session && (!wasXR || !tracked))return;
  if(session && placing){
    // DOM clicks and controller selects can arrive between XR animation frames.
    placeRequested=floor.valid;
    return;
  }
  if(game.phase==='dead'||game.phase==='won'){retry();return;}
  if(waiting)return;
  if(game.phase==='start'){if(session)game.height=inputHead.y;game.begin();previous.copy(inputHead);showMenu('','');}else if(game.air===0){game.hop();audio.note(71,.10,game.x,game.z,.12);}
}
$('rescan').onclick=()=>{if(session)recalibrate();};
$('action').onclick=action;$('exit').onclick=()=>session?.end();
$('sound').onclick=()=>{const playing=audio.ctx?.state==='running'&&!audio.muted;audio.unlock();if(playing||audio.muted)audio.toggle();};
const mapping={arrowup:'w',arrowdown:'s',arrowleft:'a',arrowright:'d'};
window.addEventListener('keydown',e=>{
  if(session)return;const k=e.key.toLowerCase();if(!['w','a','s','d',' ','shift','v','r','enter',...Object.keys(mapping)].includes(k))return;
  if(e.target.tagName==='BUTTON' && (k===' '||k==='enter'))return;
  e.preventDefault();keys.add(mapping[k]||k);if(e.repeat)return;
  audio.unlock();
  if(k==='v')orbit=!orbit;
  if(k==='r')retry();
  if(k===' '||k==='enter')action();
});
window.addEventListener('keyup',e=>keys.delete(mapping[e.key.toLowerCase()]||e.key.toLowerCase()));
window.addEventListener('blur',()=>keys.clear());
for(const button of $('touch').children){
  button.onpointerdown=e=>{audio.unlock();e.preventDefault();button.setPointerCapture(e.pointerId);keys.add(button.dataset.key);};
  button.onlostpointercapture=()=>keys.delete(button.dataset.key);
}
const canvas=renderer.domElement;
canvas.onpointerdown=e=>{audio.unlock();canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY};};
canvas.onpointermove=e=>{if(!drag||session)return;yaw-=(e.clientX-drag.x)*.006;pitch=T.MathUtils.clamp(pitch-(e.clientY-drag.y)*.005,-1.3,1.05);drag.x=e.clientX;drag.y=e.clientY;};
canvas.onlostpointercapture=()=>drag=null;
$('overlay').addEventListener('beforexrselect',e=>{if(e.target.closest('button'))e.preventDefault();});
function recalibrate(){
  hideDeath();
  floor.reset();placing=true;waiting=false;placeRequested=false;tracked=false;
  game.reset(AR_GAP);bank=0;root.visible=false;reticle.visible=false;pip.visible=false;
  $('rescan').hidden=!floor.offerRescan;$('action').disabled=true;
}
function onSpaceReset(event){
  tracked=false;bank=0;placeRequested=false;
  if(!floor.preserveOnReset(event.transform))recalibrate();
}
function onVisibilityChange(){
  if(session?.visibilityState==='visible')return;
  // A hidden session may stop sending frames before the frame loop sees the loss.
  tracked=false;bank=0;placeRequested=false;
  if(placing)floor.invalidate('AR session paused.');
}
function pauseTracking(message){
  tracked=false;bank=0;placeRequested=false;
  if(placing)floor.invalidate(message);
  root.visible=false;reticle.visible=false;pip.visible=false;trackingSign.visible=false;
  $('hint').textContent=message;$('action').disabled=true;
  if(debug)$('debug').textContent=message;
  renderer.clear();
}
$('enter').onclick=async()=>{
  if(session)return;audio.unlock();$('enter').disabled=true;$('status').textContent='';
  try{
    if(!navigator.xr)throw Error('WebXR unavailable. Desktop practice is ready.');
    // Hit testing is required for the aimed scanner. Plane detection, anchors,
    // depth, and the DOM overlay are used when the browser exposes them.
    const s=await navigator.xr.requestSession('immersive-ar',{
      requiredFeatures:new URLSearchParams(location.search).has('down')?['local']:['local','hit-test'],optionalFeatures:[...(new URLSearchParams(location.search).has('down')?['hit-test']:[]),'plane-detection','anchors','depth-sensing','dom-overlay'],
      depthSensing:{usagePreference:['gpu-optimized'],dataFormatPreference:['float32','luminance-alpha']},domOverlay:{root:$('overlay')}
    });
    session=s;s.addEventListener('end',endAR,{once:true});s.addEventListener('select',action);
    s.addEventListener('visibilitychange',onVisibilityChange);
    const ref=await s.requestReferenceSpace('local');
    if(session!==s)return;
    const viewerSpace=new URLSearchParams(location.search).has('down')?null:await s.requestReferenceSpace('viewer');
    floor.setup(s,ref,viewerSpace);await renderer.xr.setSession(s);
    if(session!==s)return;
    renderer.xr.setReferenceSpace(ref);ref.addEventListener('reset',onSpaceReset);
    if(s.supportedFrameRates?.includes(72))s.updateTargetFrameRate(72).catch(()=>{});
    studio.visible=false;root.matrixAutoUpdate=false;scene.background=null;camera.position.set(0,0,0);camera.rotation.set(0,0,0);
    recalibrate();$('exit').hidden=false;wasXR=true;
  }catch(e){if(session)await session.end().catch(()=>{});$('status').textContent=e.message;$('enter').disabled=false;}
};
function endAR(){
  hideDeath();
  session?.removeEventListener('visibilitychange',onVisibilityChange);
  floor.space?.removeEventListener('reset',onSpaceReset);placeRequested=false;
  floor.dispose();session=null;placing=false;waiting=false;wasXR=false;tracked=true;studio.visible=true;
  root.matrixAutoUpdate=true;root.matrix.identity();root.visible=true;root.updateMatrixWorld(true);
  reticle.visible=false;trackingSign.visible=false;$('rescan').hidden=true;$('exit').hidden=true;$('enter').disabled=false;game.reset(GAP);intro();resize();
}
function pulse(strength){
  if(!session)return;
  let sent=false;
  for(const source of session.inputSources){const motor=source.gamepad?.hapticActuators?.[0];
    if(motor){sent=true;motor.pulse(strength,55)?.catch(()=>{});}}
  if(!sent)navigator.vibrate?.(22);
}
function feedback(){
  // Game rules emit one event per fixed step; this turns it into sound and UI.
  if(!game.event)return;
  if(game.event==='rescue'||game.event==='home'){
    const home=game.event==='home';
    art.burst(game.x,.9,game.z,home?'KITTEN HOME':'TO THE BASKET');
    audio.note(home?84:76,.22,game.x,game.z,.18);pulse(.18);return;
  }
  if(game.event==='wood'){audio.wood(game.x,game.z);return;}
  if(game.event==='dead'||game.event==='win'){
    art.burst(game.x,.45,game.z,game.phase==='won'?'FINISH':'CRASH');audio.note(game.phase==='won'?84:37,.4,game.x,game.z,.28);pulse(.65);
    if(game.event==='dead'){showDeath();return;}
    menu.position.set(game.x,game.height+.08,-game.z-1.7);
    menu.rotation.y=0;showMenu(game.phase==='won'?'COURSE COMPLETE':'RUN OVER','SCORE '+game.score+'   /   RETRY');
  }else{
    art.burst(game.x,.95,game.z,'+1 COIN');
    audio.note(86,.19,game.x,game.z,.16);pulse(.2);
    game.message='Coin collected';
  }
}
function physics(dt){
  if(game.phase!=='play')return;
  if(session){
    // Interpolate physical samples across fixed steps so a stalled frame cannot
    // jump straight from the near bank to the far bank without collision checks.
    game.tick(sample.x,-sample.z,sample.y,dt);
  }else{
    const dx=Number(keys.has('d'))-Number(keys.has('a')),dz=Number(keys.has('w'))-Number(keys.has('s'));
    const speed=1.65*dt/Math.max(1,Math.hypot(dx,dz));
    game.tick(game.x+(dx*Math.cos(yaw)-dz*Math.sin(yaw))*speed,game.z+(dz*Math.cos(yaw)+dx*Math.sin(yaw))*speed,
      keys.has('shift')?1.02:1.52,dt,true);
  }
  feedback();
}
function frame(ms,frameXR){
  audio.music();
  // Clamp long pauses, then accumulate time for fixed-size physics steps.
  const frameSeconds=Math.max(0,(ms-last)/1000),dt=Math.min(.10,frameSeconds);last=ms;
  if(session && (!wasXR||!frameXR))return;
  if(session){
    const pose=frameXR.getViewerPose(floor.space);
    if(session.visibilityState!=='visible'){pauseTracking('AR session paused.');return;}
    if(!pose||pose.emulatedPosition){pauseTracking('Waiting for camera position. Slowly scan a tile seam.');return;}
    const p=pose.transform.position;eye.set(p.x,p.y,p.z);
    if(placing){
      floor.scan(frameXR,pose,placeRequested,ms);placeRequested=false;
      if(floor.locked){placing=false;waiting=true;armStart=false;intro();}
    }
    if(!placing){
      if(!floor.updateLock(frameXR)){pauseTracking(floor.label);return;}
      // One room-space transform drives the course, collisions and the start ring.
      root.visible=true;root.matrix.copy(floor.matrix);root.matrixWorldNeedsUpdate=true;
      inputHead.copy(eye);root.worldToLocal(inputHead);
      if(!tracked)previous.copy(inputHead);
      if(waiting && Math.hypot(inputHead.x,inputHead.z)<.55){
        waiting=false;game.height=inputHead.y;previous.copy(inputHead);
        if(armStart){game.begin();showMenu('','');}
      }
      headingVector.set(-pose.transform.matrix[8],-pose.transform.matrix[9],-pose.transform.matrix[10]);
      root.getWorldQuaternion(worldQuat);headingVector.applyQuaternion(worldQuat.invert());xrHeading=Math.atan2(headingVector.x,-headingVector.z);
    }
    reticle.visible=!placing||floor.previewVisible;
    reticle.material.color.setHex(placing&&!floor.valid?0xb3c4c8:0xffbd42);
    $('action').disabled=(placing&&!floor.valid)||waiting;
    if(reticle.visible){reticle.matrix.copy(floor.matrix);reticle.matrixWorldNeedsUpdate=true;}
    tracked=true;
    trackingSign.visible=placing&&!session.domOverlayState;
    if(trackingSign.visible){
      const text=floor.valid?'SELECT TO PLACE':floor.previewVisible?'CHECKING FLOOR':'SCAN THE FLOOR';
      if(text!==trackingText){trackingSign.userData.write(text);trackingText=text;}
      trackingSign.quaternion.copy(pose.transform.orientation);
      trackingSign.position.set(0,.19,-1.22).applyQuaternion(trackingSign.quaternion).add(eye);
    }
  }
  // Pause simulation during floor placement and while the player returns to start.
  if(!placing&&!waiting){
    bank+=dt;const steps=Math.floor(bank/STEP);
    for(let i=0;i<steps;i++){if(session)sample.lerpVectors(previous,inputHead,(i+1)/steps);physics(STEP);bank-=STEP;}
    if(steps)previous.copy(inputHead);
  }
  if(!session){
    camera.rotation.set(pitch,yaw,0,'YXZ');camera.position.set(game.x,game.height+game.air,-game.z);
    if(orbit){camera.position.add(vec.set(0,1.15,2.65).applyAxisAngle(axis,yaw));camera.lookAt(game.x,.55,-game.z);}
    eye.copy(camera.position);camera.layers.set(0);if(orbit)camera.layers.enable(3);
  }
  // Draw the active course and update spatial audio after physics has advanced.
  if(!placing){art.draw(game,dt,eye);audio.update(game,session?xrHeading:-yaw);}
  selector.visible=Math.floor(ms/430)%2===0;
  if((game.phase==='dead'||game.phase==='won') && menu.visible){menu.position.copy(eye);root.worldToLocal(menu.position);
    const a=session?xrHeading:-yaw;menu.position.x+=Math.sin(a)*1.6;menu.position.z-=Math.cos(a)*1.6;menu.lookAt(eye);}
  if(ms-lastPip>85 && !placing){
    lastPip=ms;const reverse=1;
    observer.position.set(game.x+1.1,2.25,-game.z+reverse*2.05);root.localToWorld(observer.position);
    vec.set(game.x,.34,-game.z);root.localToWorld(vec);observer.lookAt(vec);
    const old=renderer.getRenderTarget();const enabled=renderer.xr.enabled;
    renderer.xr.enabled=false;pip.visible=false;renderer.setRenderTarget(target);renderer.setClearColor(0x484254,1);
    renderer.render(scene,observer);renderer.setRenderTarget(old);renderer.xr.enabled=enabled;renderer.setClearColor(0,0);
  }
  // Put the spectator monitor on the side of the first-person view. Its pose
  // comes from the tracked viewer even on headsets without DOM overlays.
  pip.visible=!placing;
  if(pip.visible){
    const cam=session?renderer.xr.getCamera():camera;
    if(!session)cam.updateMatrixWorld();
    const view=session?cam.cameras[0]:cam;
    if(view){
      const proj=view.projectionMatrix.elements,dist=1.1;
      const halfWidth=dist/proj[0],halfHeight=dist/proj[5],w=Math.min(.36,halfWidth*.64);
      pip.scale.setScalar(w/.36);
      pip.position.set(halfWidth-w*.56,halfHeight-w*.37,-dist).applyMatrix4(view.matrixWorld);
      view.getWorldQuaternion(pip.quaternion);
    }
  }
  renderer.render(scene,camera);
  stableFrames++;fpsTime+=frameSeconds;if(fpsTime>=.5){fps=Math.round(stableFrames/fpsTime);stableFrames=0;fpsTime=0;}
  if(ms>=uiAt){
    uiAt=ms+180;$('rescan').hidden=!session||!floor.offerRescan;$('hud').textContent='Lane '+game.furthest+'/'+(game.lanes.length-1)+'  ·  Time '+Math.floor(game.t/60)+':'+String(Math.floor(game.t%60)).padStart(2,'0')+'  ·  Score '+game.score;
    $('sound').textContent=audio.ctx?.state==='running'&&!audio.muted?'Mute sound':'Enable sound';
    $('hint').textContent=placing?floor.label:
      waiting?'Move to the amber ring · '+Math.hypot(inputHead.x,inputHead.z).toFixed(1)+' m':game.phase==='dead'||game.phase==='won'?game.message:game.phase==='start'?'Begin the crossing':game.kitten==='carrying'?'put kitten in basket':game.kitten==='waiting'&&Math.abs(game.z-game.rescueZ)<game.gap?'pick up crying kitten':(game.lanes[Math.min(game.furthest+1,game.lanes.length-1)].kind==='pendulum'?'Let the weight swing aside, then walk through':'Cross when clear · avoid red hazards');
    $('action').textContent=placing?'Place start':game.phase==='dead'||game.phase==='won'?'Retry':game.phase==='start'?'Start run':'Hop';
    $('action').disabled=(placing&&!floor.valid)||waiting;
    if(debug){$('debug').hidden=false;$('debug').textContent=fps+' FPS · 72 Hz physics\n'+(session?floor.diagnostic:'Simulator')+' · '+(renderer.xr.hasDepthSensing()?'depth active':'no depth');}
  }
}
const axis=new T.Vector3(0,1,0);
renderer.setAnimationLoop(frame);
