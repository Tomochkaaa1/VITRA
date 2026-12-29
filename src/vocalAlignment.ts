import type {Part} from './lyrics.ts'
import {folded} from './vocalMetadata.ts'

type Match = {tag?:string; similarity:number; context:number; coverage:number; completeness:number}
const empty = ():Match=>({similarity:0,context:0,coverage:0,completeness:0})

// Bounded Levenshtein for transcription differences. Compare unique token
// pairs once, with a work limit independent of the number of repeated words.
function near(a:string,b:string) {
  const size=Math.max(a.length,b.length)
  if (size<5 || size>48 || Math.abs(a.length-b.length)>2) return false
  const limit=size>=11 ? 2 : 1
  const cost=Array.from({length:b.length+1},(_,i)=>i)
  for (let i=1;i<=a.length;i++) {
    let prev=cost[0], min=cost[0]=i
    for (let j=1;j<=b.length;j++) {
      const old=cost[j]
      cost[j]=Math.min(cost[j]+1,cost[j-1]+1,prev+Number(a[i-1]!==b[j-1]))
      prev=old
      min=Math.min(min,cost[j])
    }
    if (min>limit) return false
  }
  return cost[b.length]<=limit
}

export function evidence(target:Part[],reference:Part[]) {
  const left=target.map(p=>folded(p.text)), right=reference.map(p=>folded(p.text))
  const result=left.map(empty)
  const a=left.map(s=>s.replaceAll(' ','')), b=right.map(s=>s.replaceAll(' ',''))
  const count=right.filter(Boolean).length
  if (!count) return result
  const completeness=right.filter((s,i)=>s && reference[i].section).length/count
  // Exact streams can break anywhere. A line crossing a change of voice
  // cannot be assigned to either side as a whole.
  if (a.join('')===b.join('')) {
    let j=0, offset=0
    for (let i=0;i<a.length;i++) {
      let remaining=a[i].length
      const tags=new Set<string | undefined>()
      while (remaining && j<b.length) {
        const n=Math.min(remaining,b[j].length-offset)
        if (n) tags.add(reference[j].section)
        remaining-=n
        offset+=n
        if (offset===b[j].length) { j++; offset=0 }
      }
      if (tags.size===1) result[i]={tag:[...tags][0],similarity:1,context:1,coverage:1,completeness}
    }
    return result
  }

  const words=(rows:string[])=>rows.flatMap((s,line)=>s ? s.split(' ').map(text=>({text,line})) : [])
  const x=words(left), y=words(right)
  const width=y.length+1, cells=(x.length+1)*width
  if (!x.length || !y.length || cells>1500000) return result
  const prefix=new Uint32Array(cells), suffix=new Uint32Array(cells), weights=new Uint8Array(cells)
  const fuzzy=new Map<string,boolean>()
  for (let i=0;i<x.length;i++) for (let j=0;j<y.length;j++) {
    const k=i*width+j, u=x[i].text, v=y[j].text
    if (u===v) weights[k]=10
    else if (u.length>=4 && v.length>=4 && u.length<=48 && v.length<=48 &&
      Math.abs(u.length-v.length)<=2 && (u[0]===v[0] || u.at(-1)===v.at(-1))) {
      const id=u+' '+v
      if (!fuzzy.has(id) && fuzzy.size<18000) fuzzy.set(id,near(u,v))
      if (fuzzy.get(id)) weights[k]=7
    }
    prefix[k+width+1]=Math.max(prefix[k]+weights[k],prefix[k+1],prefix[k+width])
  }
  const best=prefix[cells-1], coverage=best/(10*Math.max(x.length,y.length))
  if (coverage<.68) return result
  // A token must be present in EVERY optimal path. Conflicting sections or
  // an equally plausible skipped occurrence invalidate the complete line.
  const rejected=new Set<number>(), edited=new Set<number>()
  const first=new Int32Array(left.length).fill(-1), last=first.slice()
  const sum=new Uint32Array(left.length)
  for (let i=x.length-1;i>=0;i--) {
    const line=x[i].line
    let weight=10
    for (let j=y.length;j>=0;j--) {
      const k=i*width+j
      if (prefix[k]+suffix[k+width]===best) rejected.add(line)
      if (j===y.length) continue
      suffix[k]=Math.max(suffix[k+width+1]+weights[k],suffix[k+1],suffix[k+width])
      if (weights[k] && prefix[k]+weights[k]+suffix[k+width+1]===best) {
        const tag=reference[y[j].line].section
        if (!tag || (result[line].tag && result[line].tag!==tag)) rejected.add(line)
        result[line].tag=tag
        weight=Math.min(weight,weights[k])
        first[line]=j
        if (last[line]===-1) last[line]=j
      }
    }
    if (weight<10) edited.add(line)
    sum[line]+=weight
  }
  for (let i=0;i<left.length;i++) {
    if (rejected.has(i) || !result[i].tag) { result[i]=empty(); continue }
    const length=left[i].split(' ').length
    const similarity=sum[i]/(10*length)
    const neighbors=[i-1,i+1].filter(n=>n>=0 && n<left.length && left[n])
    const adjacent=neighbors.filter(n=>first[n]>=0 && !rejected.has(n) &&
      (n<i ? first[i]-last[n] : first[n]-last[i])===1)
    const anchors=adjacent.filter(n=>!edited.has(n))
    const context=neighbors.length ? (.8*adjacent.length+.2*anchors.length)/neighbors.length : 0
    if (edited.has(i) && (!anchors.length || similarity<.8)) { result[i]=empty(); continue }
    // Never bridge an intervening section that the target transcript omitted.
    if (last[i]-first[i]+1>length && reference.slice(y[first[i]].line,y[last[i]].line+1)
      .some(p=>p.section!==result[i].tag)) { result[i]=empty(); continue }
    result[i]={tag:result[i].tag,similarity,context,coverage,completeness}
  }
  return result
}

export function align(target:Part[],reference:Part[]) {
  return evidence(target,reference).map(m=>m.tag)
}

// Ranking points, not probabilities. Only already unambiguous annotations
// reach this stage. Metadata never converts an unmarked line into a role.
export function matchScore(m:Match,track:number,artist:number) {
  return m.tag ? Math.round(15*track+15*artist+30*m.similarity+20*m.coverage+10*m.context+10*m.completeness) : 0
}
