import { Matrix4, Vector3 } from 'three';

// These tolerances compare sensor reports. Neither sets the height of the course.
const SAME_SURFACE = 0.025;
const RAY_ROUNDOFF = 0.001;
const MIN_UP = 0.96;
const planeFromWorld = new Matrix4();
const localPoint = new Vector3();

function contains(polygon, x, z) {
  if (!polygon || polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j], b = polygon[i];
    const dx = b.x - a.x, dz = b.z - a.z;
    const cross = (x - a.x) * dz - (z - a.z) * dx;
    if (Math.abs(cross) <= 1e-6 * Math.hypot(dx, dz) &&
        (x - a.x) * (x - b.x) + (z - a.z) * (z - b.z) <= 0) return true;
    if ((a.z > z) !== (b.z > z) && x < a.x + dx * (z - a.z) / dz) inside = !inside;
  }
  return inside;
}

function intersectPlane(origin, plane, transform) {
  const normal = new Vector3().fromArray(transform.matrix, 4).normalize();
  if (Math.abs(normal.y) < 1e-6) return null;
  // X(t) = origin + t * (0,-1,0). Solve n · (X(t) - planeOrigin) = 0.
  const distance = localPoint.copy(origin).sub(transform.position).dot(normal) / normal.y;
  if (!(distance > 0)) return null;
  const point = new Vector3(origin.x, origin.y - distance, origin.z);
  localPoint.copy(point).applyMatrix4(planeFromWorld.fromArray(transform.matrix).invert());
  if (!contains(plane.polygon, localPoint.x, localPoint.z)) return null;
  return { point, normal, label: plane.semanticLabel };
}

function isFloorLabel(contact) {
  return contact.label === 'floor' || contact.label === 'ground';
}

// Both inputs are measurements of the SAME room-space ray. Never extend a
// screen-centre hit or an infinite mathematical plane into unmapped space.
export function measureBelow(frame, space, origin, hits, planes) {
  const contacts = [];
  for (const plane of planes ?? []) {
    const pose = frame.getPose(plane.planeSpace, space);
    if (!pose || pose.emulatedPosition) continue;
    const contact = intersectPlane(origin, plane, pose.transform);
    if (contact) contacts.push(contact);
  }
  for (const hit of hits) {
    const pose = hit.getPose(space);
    if (!pose || pose.emulatedPosition) continue;
    const measured = pose.transform.position;
    const dx = origin.x - measured.x, dz = origin.z - measured.z;
    if (measured.y >= origin.y || Math.hypot(dx, dz) > RAY_ROUNDOFF) continue;
    const normal = new Vector3().fromArray(pose.transform.matrix, 4).normalize();
    // Remove coordinate roundoff along X/Z without inventing a floor height.
    const y = normal.y >= MIN_UP ? measured.y - (normal.x * dx + normal.z * dz) / normal.y : measured.y;
    if (y >= origin.y) continue;
    contacts.push({
      point: new Vector3(origin.x, y, origin.z), normal,
      hit, transform: pose.transform,
    });
  }
  if (!contacts.length) return { reason: 'Scan the floor below the starting spot. Move the phone slowly sideways.' };

  // A higher Y is the first intersection along a ray travelling downward.
  contacts.sort((a, b) => b.point.y - a.point.y);
  const top = contacts.filter(c => contacts[0].point.y - c.point.y <= SAME_SURFACE);
  if (top.some(c => c.normal.y < MIN_UP || (c.label && !isFloorLabel(c)))) {
    return { reason: 'An obstruction is under the starting spot. Move over bare floor and rescan.' };
  }
  const floor = top.find(isFloorLabel);
  if (!floor && contacts.slice(top.length).some(c => c.normal.y >= MIN_UP && (!c.label || isFloorLabel(c)))) {
    return { reason: 'Two surface heights here. Move over clear floor and rescan.' };
  }
  return { surface: floor ?? top[0], nativeHit: top.find(c => c.hit) };
}
