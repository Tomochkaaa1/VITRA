import assert from 'node:assert/strict'
import { liquidDefaults, liquidShape } from '../src/morphGeometry.ts'

for (const [left,top,width,height] of [
  [0,0,396,320], [-320,58,364,606], [-126,425,318,228], [-12,-214,68,190],
]) {
  const button = {left:0,top:0,width:44,height:44}
  const panel = {left,top,width,height}
  const frame = t=>liquidShape(button,panel,t)
  const initial = frame(0), last = frame(1)
  assert.equal(initial.radius,22)
  assert.equal(last.cx-last.hx,left)
  assert.equal(last.cy-last.hy,top)
  assert.equal(last.hx*2,width)
  assert.equal(last.hy*2,height)
  assert.equal(last.blob,undefined)
  assert(frame(.58).hx>last.hx)
  assert.equal(liquidShape(button,panel,.58,{...liquidDefaults,bounce:0}).hx,last.hx)
  for (let i=0;i<=liquidDefaults.duration;i++) {
    const {blob,hx,hy,radius} = frame(i/liquidDefaults.duration)
    assert(radius>0 && radius<=Math.min(hx,hy))
    if (!blob) continue
    const a = Math.abs(blob.x)-hx+radius, b = Math.abs(blob.y)-hy+radius
    const distance = Math.hypot(Math.max(a,0),Math.max(b,0))+Math.min(Math.max(a,b),0)-radius
    // At the midpoint of the gap the two distances are equal; smooth union
    // subtracts k/4. The zero contour must never split into separate islands.
    assert((distance-blob.r)*.5-blob.k/4<0)
  }
}
console.log('PASS liquid bridge, corners, endpoints and overshoot')
