const { arc } = require('./compose')
function review(film, cues, draft, lenses = []) {
  const index = cues.map((c) => ({
    ...c,
    warning: lenses[c.shot]?.warning,
    edge: film.shots[c.shot]?.edge,
  }))
  const data = JSON.stringify({ fps: film.fps, end: film.totalFrames, cues: index }).replaceAll(
    '<',
    '\\u003c',
  )
  const d = Array.from({ length: 481 }, (_, i) => i * 4 + ',' + arc(i * 4).toFixed(2)).join(' ')
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ArcFilm · 逐帧审片</title>
<style>
*{box-sizing:border-box}body{background:#f6f3ec;color:#182928;margin:3vw auto;width:94%;max-width:1480px;font:16px/1.55 system-ui}
header,section,footer{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}h1{font:600 30px Georgia,serif}
main{display:grid;grid-template-columns:1fr 285px;gap:20px}article{min-width:0}aside{max-height:calc(52vw - 60px);overflow:auto}
figure{margin:0;position:relative;background:black;aspect-ratio:16/9}video,svg{position:absolute;width:100%;height:100%}svg{pointer-events:none}
button,a,select{border:none;background:none;font:inherit;color:inherit;cursor:pointer;padding:7px}a:hover,button:hover{color:#ae4821}
aside button{width:100%;text-align:left;border-bottom:1px solid #ccd2c8;font-size:14px}
.active,#play{color:#fff9ea;background:#142c30}input{width:100%;accent-color:#e17046}footer{color:#586663;font-size:14px;margin-top:14px}output{font-family:monospace}
@media(max-width:850px){main{display:block}aside{max-height:40vh}section{gap:3px}h1{font-size:23px}}
</style><header><h1>ArcFilm　/　${draft ? '分镜预演' : '逐帧审片'}</h1><nav><a href="contact.jpg">逐镜图</a><a href="guide.jpg">弧线校对</a><a href="cuts.tsv">时间表</a></nav></header>
<main><article><figure id="screen"><video loop playsinline preload="auto" src="${draft ? 'draft' : 'film'}.mp4"></video><svg style="display:none" viewBox="0 0 1920 1080"><polyline fill="none" stroke="#36ffda" stroke-width="3" points="${d}"/><rect x="557" y="378" width="806" height="140" stroke="#fff" stroke-dasharray="7 6" fill="none"/></svg></figure>
<input aria-label="定位到帧" type="range" min="0" value="0"><section><button id="play">播放</button><button id="back">← 前一帧</button><button id="next">后一帧 →</button><output></output><select aria-label="播放速度"><option>1</option><option>0.5</option><option>0.25</option></select><button id="arc">校对 A</button><button id="full">全屏 F</button></section>
<footer><span>空格播放或暂停　·　青线为参考弧，虚线框为题字区</span><span id="event"></span></footer></article><aside></aside></main>
<script>
const {fps,end,cues}=${data}, $=s=>document.querySelector(s), v=$('video'), slider=$('input')
let frame=0,active=-1
slider.max=end-1
const buttons=cues.map(c=>{
 const b=document.createElement('button')
 b.textContent=String(c.frame).padStart(3,'0')+'　'+c.caption+'　'+c.kind+(c.warning?' ⚠':'')
 b.onclick=()=>seek(c.frame)
 $('aside').append(b)
 return b
})
function update(n){
 frame=Math.min(end-1,Math.max(0,n))
 slider.value=frame
 $('output').textContent=frame+' / '+(end-1)+'　'+(frame/fps).toFixed(2)+' s'
 const i=cues.findLastIndex(c=>c.frame<=frame)
 if(active===i)return
 buttons[active]?.classList.remove('active')
 active=i;buttons[i].classList.add('active')
 $('aside').scrollTop=buttons[i].offsetTop-buttons[0].offsetTop-100
 const item=cues[i]
 $('#event').textContent=item.warning?'第 '+(item.shot+1)+' 张 · '+item.edge+'　'+item.warning:item.label||item.kind
}
function seek(n){v.pause();update(n);v.currentTime=(frame+.25)/fps}
function tick(t,m){if(!v.paused&&!v.seeking)update(Math.round(m.mediaTime*fps));v.requestVideoFrameCallback(tick)}
if(v.requestVideoFrameCallback)v.requestVideoFrameCallback(tick)
else v.ontimeupdate=()=>{if(!v.paused)update(Math.floor(v.currentTime*fps))}
slider.oninput=()=>seek(+slider.value)
$('select').onchange=e=>v.playbackRate=+e.target.value
v.onplay=()=>$('#play').textContent='暂停'
v.onpause=()=>$('#play').textContent='播放'
v.onclick=$('#play').onclick=()=>v.paused?v.play():v.pause()
$('#back').onclick=()=>seek(frame-1)
$('#next').onclick=()=>seek(frame+1)
$('#arc').onclick=()=>{const s=$('svg').style;s.display=s.display==='none'?'block':'none'}
$('#full').onclick=()=>document.fullscreenElement?document.exitFullscreen():$('#screen').requestFullscreen()
document.onkeydown=e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||e.target.tagName==='SELECT')return
 const action={Space:'play',ArrowLeft:'back',ArrowRight:'next',KeyA:'arc',KeyF:'full'}[e.code]
 if(action){e.preventDefault();$('#'+action).click()}
}
update(0)
</script></html>`
}
module.exports = { review }
