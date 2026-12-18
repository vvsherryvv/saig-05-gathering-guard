"use strict";
const $=id=>document.getElementById(id), put=(id,v)=>$(id).textContent=v;
const pad=n=>String(n).padStart(2,"0");
function clock(t){
  const d=Math.floor(t/86400);
  return (d?"+"+d+"日 ":"")+[Math.floor(t/3600)%24,Math.floor(t/60)%60,t%60].map(pad).join(":");
}
const seconds=id=>$(id).value.split(":").reduce((t,n,i)=>t+Number(n)*[3600,60,1][i],0);
const pretty=t=>t>=60?Math.floor(t/60)+"分"+(t%60?t%60+"秒":""):t+"秒";
const names={rise:"人数突增",stay:"持续围聚",roi:"观察区",queue:"排队区",show:"表演区"};
const scenes=[
  ["人数突增",1,10],["持续围聚",5,60],["排队区白名单",9,60,"queue"],
  ["表演区白名单",5,60,"show"],["活动时段",1,10,"quiet"],["正常通行",13,60],
  ["🌧 雨中突增",1,10,null,"winter"],["❄ 雪中围聚",5,60,null,"winter"]
];
const defaults={interval:10,window:60,rise:10,minimum:8,dwell:180,radius:34,cooldown:300,start:"14:00:00",from:"13:30",to:"15:00"};
const resetBoxes=()=>({roi:[0,0,1,1],queue:[.04,.29,.88,.8],show:[.2,.31,.84,.84]});
let boxes=resetBoxes(), frames=[],rows=[],events=[],index=0,seriesId="",source="",config=null,tool="",drag=null,timer,toastTimer,version=0,busy=false;
const logs=JSON.parse(localStorage.getItem("gather05reviews")||"[]");
const pic=$("picture"), plot=$("plot");
function tell(text){put("toast",text);$("toast").hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").hidden=true,3500);}
function readConfig(){
  for(const el of document.querySelectorAll('input[type="number"],input[type="time"]')){
    if(!el.checkValidity())throw Error("请检查拍摄时间、间隔和阈值是否在有效范围内");
  }
  if($("quiet").checked && seconds("from")===seconds("to"))throw Error("活动起止时间不能相同");
  const cfg={start:seconds("start"),roi:boxes.roi,quiet:$("quiet").checked?[seconds("from"),seconds("to")]:null};
  for(const k of ["queue","show"])cfg[k]=$(k).checked?boxes[k]:null;
  for(const k of ["interval","window","rise","minimum","radius","dwell","cooldown"])cfg[k]=Number($(k).value);
  cfg.radius/=100;
  return cfg;
}
function settings(){
  return {boxes,values:Object.fromEntries(Object.keys(defaults).map(k=>[k,$(k).value])),checks:["queue","show","quiet"].filter(k=>$(k).checked)};
}
function apply(s){
  boxes=s.boxes;
  for(const [k,v] of Object.entries(s.values))$(k).value=v;
  for(const k of ["queue","show","quiet"])$(k).checked=s.checks.includes(k);
}
async function evaluate(data,cfg){
  const response=await fetch("/api/evaluate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...cfg,frames:data.map(f=>f.points)})});
  if(!response.ok)throw Error("无法计算，请检查区域和参数");
  return response.json();
}
async function recalc(){
  stop();
  if(busy||!frames.length)return;
  const v=++version;
  try{
    const cfg=readConfig(),data=await evaluate(frames,cfg);
    if(v!==version)return;
    config=cfg;rows=data.rows;events=data.events;
    refresh();display(index);
  }catch(e){if(v===version)tell(e.message+"，当前结果沿用上次有效设置");}
}
function stop(){clearInterval(timer);timer=null;put("play","▶ 逐张演示");}
async function load(files,preset=-1){
  if(busy||!files.length)return;
  if(files.length>180||files.some(f=>f.size>16777216)||files.reduce((s,f)=>s+(f.size||0),0)>268435456)
    return tell("最多 180 张，每张限 16 MB，整批限 256 MB");
  stop();setTool("");version++;busy=true;
  const old=settings(),next=[];
  $("wait").classList.add("visible");$("upload").disabled=true;
  document.querySelector("main").inert=true;
  try{
    if(preset>=0){
      const [,first,interval,white]=scenes[preset];
      apply({values:{...defaults,interval},boxes:resetBoxes(),checks:white?[white]:[]});
    }else if(source.includes("演练")){
      // Never transfer a demo exemption silently to an imported scene.
      boxes=resetBoxes();boxes.roi=[0,0,1,1];
      for(const k of ["queue","show","quiet"])$(k).checked=false;
    }
    const cfg=readConfig();
    for(const item of files){
      put("wait","⚡ 本机逐张识别 "+(next.length+1)+" / "+files.length);
      const file=typeof item==="string"?await(await fetch(item)).blob():item;
      const fd=new FormData();fd.append("file",file,"frame");
      const res=await fetch("/api/analyze",{method:"POST",body:fd}),d=await res.json();
      if(!res.ok)throw Error("第 "+(next.length+1)+" 张："+d.detail);
      const url=URL.createObjectURL(file);
      next.push({...d,url});
    }
    const result=await evaluate(next,cfg);
    frames.forEach(f=>URL.revokeObjectURL(f.url));
    frames=next;rows=result.rows;events=result.events;config=cfg;seriesId=crypto.randomUUID().slice(0,8);
    source=preset<0?"本地图片":scenes[preset][0]+" · 演练";
    [...$("tabs").children].forEach((b,i)=>b.classList.toggle("active",i===preset));
    refresh();display(frames.length-1);
    if(preset<0)tell("请核对时间、拍摄间隔与区域。可载入已保存的白名单方案。");
  }catch(e){
    next.forEach(f=>URL.revokeObjectURL(f.url));apply(old);tell(e.message);
  }finally{
    busy=false;$("wait").classList.remove("visible");$("upload").disabled=false;
    document.querySelector("main").inert=false;
  }
}
function refresh(){
  $("strip").replaceChildren();$("events").replaceChildren();
  rows.forEach((r,i)=>{
    const tile=document.createElement("button");tile.className="tile"+(r.active.length?" hot":"");
    const img=new Image();img.src=frames[i].url;img.loading="lazy";img.alt="第 "+(i+1)+" 张";
    tile.append(img,clock(r.time)+" · "+r.total+"人");tile.onclick=()=>jump(i);$("strip").append(tile);
  });
  put("nEvents",events.length+" 条");
  for(const e of events){
    const r=rows[e.index],b=document.createElement("button"),img=new Image(),div=document.createElement("div");
    b.className="event";img.src=frames[e.index].url;
    const title=document.createElement("b"),sub=document.createElement("small");
    title.textContent=names[e.kind]+" · "+clock(r.time);
    sub.textContent=e.kind==="rise"?pretty(r.span)+"内增加 "+r.delta+" 人，当前 "+r.count+" 人":"同一位置约 "+r.peak+" 人，持续 "+pretty(r.duration);
    div.append(title,sub);b.append(img,div);b.onclick=()=>jump(e.index);$("events").append(b);
  }
  if(!events.length){
    const msg=document.createElement("div");msg.className="noevent";
    msg.textContent=rows.length===1?"单张只能统计人数，请补充连续图片":"本组暂无提示";$("events").append(msg);
  }
  $("play").disabled=rows.length<2;
  const enabled=[config.queue,config.show,config.quiet].filter(Boolean).length;
  put("summary",enabled?"已启用 "+enabled+" 项":"未启用");
}
function jump(i){stop();display(i);}
function decision(){
  return logs.find(r=>r.batch===seriesId && r.i===index && r.rule===JSON.stringify(config));
}
function display(i){
  if(!rows[i])return;
  index=i;
  const r=rows[i],f=frames[i],one=rows.length===1;
  const activity=r.active.map(k=>names[k]).join("、");
  let title="当前未发现突增或持续围聚",hint="观察区内 "+r.total+" 人，其中 "+r.count+" 人参与判断",level="normal";
  if(r.quiet){title="活动时段内 · 暂停提示";hint="仍统计人数，不累计围聚时间，活动结束后重新观察";}
  else if(one){title="单张图片 · 暂不判断异常";hint="需同一场景的连续图片，确认时间和拍摄间隔后再判断";level="observing";}
  else if(activity){
    title=activity+" · 请人工复核";level="alert";
    hint=r.active.includes("rise")?pretty(r.span)+"内从 "+(r.count-r.delta)+" 人增加到 "+r.count+" 人，净增 "+r.delta+" 人":"同一位置聚集约 "+r.peak+" 人，已持续 "+pretty(r.duration);
    if(!r.fired.length)hint+=" · 本帧不重复提醒";
  }else if(r.ignored && !r.count){title="白名单区域内 · 不提示";hint="观察区共 "+r.total+" 人，区域外仍正常判断";}
  else if(!i){title="已记录首张人数 · 等待下一张";}
  else if(r.peak>=config.minimum && config.interval<=120){title="人群较集中 · 持续观察";level="observing";hint="同处围聚 "+pretty(r.duration)+"，还需核对时长与连续帧数";}
  else if(config.interval>120 || config.interval>config.window){title="拍摄间隔较长 · 部分规则无法判断";level="observing";hint="突增需要间隔不超过窗口，围聚需要间隔不超过 120 秒";}
  put("headline",title);put("hint",hint);$("banner").className="alert-banner level-"+level;
  put("total",r.total+" 人");put("included","参与判断 "+(r.quiet?0:r.count)+" 人 · 豁免 "+(r.quiet?r.total:r.ignored)+" 人");
  put("delta",r.delta==null?"—":(r.delta>0?"+":"")+r.delta+" 人");
  put("base",config.window+" 秒内增加 "+config.rise+" 人提示");
  put("peak",r.quiet?"—":r.peak+" 人");put("need","聚集 "+config.minimum+" 人起计时");
  put("duration",pretty(r.duration));put("target","满 "+pretty(config.dwell)+" 且至少 3 张");
  $("delta").style.color=r.active.includes("rise")?"#fb7185":"#7dd3fc";
  put("meta",source+" · "+clock(r.time));put("range","共 "+pretty((rows.length-1)*config.interval));
  put("index",(index+1)+" / "+rows.length);put("timing","YOLO11m · "+f.ms+" ms");
  put("reviewHint","第 "+(index+1)+" 张 · "+(decision()?.decision||"仅作提示，请人工复核，系统不自动处置。"));
  [...$("strip").children].forEach((b,j)=>b.classList.toggle("active",i===j));
  const tile=$("strip").children[i];$("strip").scrollLeft=tile.offsetLeft-( $("strip").clientWidth-tile.clientWidth)/2;
  [...$("events").children].forEach((b,j)=>b.classList.toggle("selected",events[j]?.index===i));
  graph(plot,i);draw();
}

const inside=(b,p)=>b&&p[0]>=b[0]&&p[0]<=b[2]&&p[1]>=b[1]&&p[1]<=b[3];
let pending=0;
function draw(){
  const f=frames[index];if(!f)return;
  if(!f.img){
    const img=new Image();img.onload=()=>{if(f===frames[index])draw();};img.src=f.url;f.img=img;
    // Limit decoded bitmap retention when testing long sequences.
    frames.forEach((v,j)=>{if(Math.abs(j-index)>2)delete v.img;});
  }
  if(!f.img.naturalWidth){
    pic.getContext("2d").clearRect(0,0,pic.width,pic.height);
    pending=1;return;
  }
  pending=0;
  const scaleToFit=Math.min(1200/f.img.naturalWidth,1600/f.img.naturalHeight);
  const w=pic.width=Math.max(1,Math.round(scaleToFit*f.img.naturalWidth)),h=pic.height=Math.max(1,Math.round(scaleToFit*f.img.naturalHeight));
  const c=pic.getContext("2d"),r=rows[index];
  c.drawImage(f.img,0,0,w,h);
  function box(key,b){
    const col={roi:"#38bdf8",queue:"#34d399",show:"#c4b5fd"}[key];
    const x=b[0]*w,y=b[1]*h;
    c.fillStyle=col+(key==="roi"?"0a":"38");c.strokeStyle=col;c.lineWidth=4;
    c.fillRect(x,y,(b[2]-b[0])*w,(b[3]-b[1])*h);
    c.strokeRect(x,y,(b[2]-b[0])*w,(b[3]-b[1])*h);
    c.fillStyle="#081421ed";c.fillRect(x,y,116,39);
    c.font="bold 23px sans-serif";c.fillStyle=col;c.fillText(names[key],x+10,y+28);
  }
  for(const k of Object.keys(boxes))if(config[k])box(k,config[k]);
  if(r.center && r.peak>=config.minimum && !r.quiet){
    c.beginPath();c.ellipse(r.center[0]*w,r.center[1]*h,config.radius*w,config.radius*h,0,0,Math.PI*2);
    c.setLineDash([14,9]);c.lineWidth=4;c.strokeStyle=r.active.length?"#ff6464":"#fbbf24";c.stroke();c.setLineDash([]);
  }
  if($("dots").checked)for(const p of f.points){
    if(!inside(config.roi,p))continue;
    c.beginPath();c.arc(p[0]*w,p[1]*h,10,0,Math.PI*2);
    c.fillStyle=r.quiet||inside(config.queue,p)||inside(config.show,p)?"#34d399":"#38bdf8";c.fill();
    c.strokeStyle="#071628";c.lineWidth=4;c.stroke();c.strokeStyle="white";c.lineWidth=1.6;c.stroke();
  }
  if(drag)box(tool,rectangle(drag.a,drag.b));
}
function graph(canvas,idx){
  const c=canvas.getContext("2d"),w=canvas.width,h=canvas.height;
  const top=Math.max(4,Math.ceil(Math.max(...rows.map(r=>r.total))/4)*4);
  const x=i=>rows.length===1?w/2:80+(w-160)*i/(rows.length-1);
  const y=n=>h-57-(h-89)*n/top;
  c.fillStyle="#0a1324";c.fillRect(0,0,w,h);c.lineWidth=1.5;c.font="21px sans-serif";c.textAlign="right";
  for(let n=0;n<=4;n++){
    const a=n*top/4;
    c.strokeStyle="#263c59";c.beginPath();c.moveTo(65,y(a));c.lineTo(w-48,y(a));c.stroke();
    c.fillStyle="#a9c2de";c.fillText(a,52,y(a)+6);
  }
  c.textAlign="center";
  rows.forEach((r,i)=>{
    if(i===rows.length-1||(!(i%Math.ceil(rows.length/5)) && rows.length-1-i>=Math.ceil(rows.length/8))){
      c.fillStyle="#aac1df";c.fillText(clock(r.time).slice(-8),x(i),h-16);
    }
    if(r.quiet){
      const dx=(w-160)/Math.max(1,rows.length-1);
      c.fillStyle="#10b98126";c.fillRect(x(i)-dx/2,25,dx,h-75);
    }
  });
  for(const [key,col,width] of [["total","#fbbf24",9],["count","#38bdf8",5]]){
    c.strokeStyle=col;c.lineWidth=width;c.beginPath();
    rows.forEach((r,i)=>c.lineTo(x(i),y(key==="count"&&r.quiet?0:r[key])));c.stroke();
    rows.forEach((r,i)=>{
      if(rows.length>24 && !r.fired.length && i!==idx)return;
      const py=y(key==="count"&&r.quiet?0:r[key]);
      c.beginPath();c.arc(x(i),py,(i===idx?10:6)+(width===9?3:0),0,7);
      c.fillStyle=key==="count"&&r.fired.length?"#fb7185":col;c.fill();
    });
  }
  c.fillStyle="#fff";c.font="bold 23px sans-serif";c.fillText(rows[idx].total+"人",x(idx),y(rows[idx].total)-17);
}
plot.onclick=e=>{
  const fraction=((e.clientX-plot.getBoundingClientRect().left)/plot.clientWidth*1000-80)/840;
  jump(Math.round(Math.min(1,Math.max(0,fraction))*(rows.length-1)));
};
function setTool(k){
  tool=k;drag=null;pic.classList.toggle("drawing",!!tool);
  document.querySelectorAll("[data-box]").forEach(el=>el.classList.toggle("active",el.dataset.box===k));
  put("toolTip",tool?"拖动框选"+names[k]+"，按 Esc 取消":"选上方工具后，按住鼠标拖出矩形区域");
}
function position(e){
  const b=pic.getBoundingClientRect();
  return [(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height].map(v=>Math.max(0,Math.min(1,v)));
}
const rectangle=(a,b)=>[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])];
document.querySelectorAll("[data-box]").forEach(b=>b.onclick=()=>{stop();setTool(b.dataset.box===tool?"":b.dataset.box);draw();});
pic.onpointerdown=e=>{
  if(!tool||!frames.length)return;
  pic.setPointerCapture(e.pointerId);drag={a:position(e),b:position(e)};
};
pic.onpointermove=e=>{if(drag){drag.b=position(e);draw();}};
pic.onpointerup=e=>{
  if(!drag)return;
  const b=rectangle(drag.a,position(e));drag=null;
  if(b[2]-b[0]<.025||b[3]-b[1]<.025){tell("选区太小，请重新拖动");draw();return;}
  boxes[tool]=b;if(tool!=="roi")$(tool).checked=true;
  setTool("");recalc();
};
pic.onpointercancel=()=>{setTool("");draw();};
document.onkeydown=e=>{if(e.key==="Escape"){setTool("");draw();}};
$("clear").onclick=()=>{setTool("");boxes.roi=[0,0,1,1];$("queue").checked=$("show").checked=false;recalc();};
$("save").onclick=()=>{
  try{readConfig();localStorage.setItem("gather05config",JSON.stringify(settings()));tell("区域、时间和阈值已保存在本机");}
  catch(e){tell(e.message);}
};
$("restore").onclick=()=>{
  const s=localStorage.getItem("gather05config");if(!s)return tell("请先保存方案");
  apply(JSON.parse(s));setTool("");recalc();tell("已载入本机保存的方案");
};
$("defaults").onclick=()=>{for(const k of ["window","rise","minimum","dwell","radius","cooldown"])$(k).value=defaults[k];recalc();};
$("dots").onchange=draw;
document.querySelectorAll('main input:not(#dots)').forEach(el=>el.onchange=recalc);
$("play").onclick=()=>{
  if(timer)return stop();
  if(!rows.length)return;
  display(0);put("play","Ⅱ 暂停");
  timer=setInterval(()=>{display(index+1);if(index>=rows.length-1)stop();},1100);
};
function refreshLog(){
  put("logCount",logs.length+" 条 ▾");$("log").replaceChildren();
  logs.forEach(r=>{
    const el=document.createElement("div");el.className="review-item";
    el.textContent=r.decided+" · "+r.source+" #"+r.batch+" · 第 "+(r.i+1)+" 张 · "+r.total+" 人 · "+r.decision;
    $("log").append(el);
  });
}
document.querySelectorAll("[data-decision]").forEach(b=>b.onclick=()=>{
  if(!frames.length)return;
  stop();
  logs.unshift({batch:seriesId,i:index,rule:JSON.stringify(config),source,decided:new Date().toLocaleString("zh-CN"),decision:b.dataset.decision,total:rows[index].total});
  logs.splice(200);localStorage.setItem("gather05reviews",JSON.stringify(logs));refreshLog();display(index);
  tell("已记录第 "+(index+1)+" 张的人工复核结果");
});
$("export").onclick=()=>{
  stop();
  if(!frames.length||pending||!frames[index].img?.naturalWidth)return tell("请等待图片加载完成");
  const r=rows[index],out=document.createElement("canvas"),c=out.getContext("2d");
  out.width=1200;out.height=1320;
  c.fillStyle="#0b1322";c.fillRect(0,0,1200,1320);
  function line(t,y,size=24,color="#e5efff"){c.font="bold "+size+"px sans-serif";c.fillStyle=color;c.fillText(t,45,y,1110);}
  line("#05   "+$("headline").textContent,54,35,"#7dd3fc");
  line(source+"   ·   "+seriesId+"   ·   第 "+(index+1)+" 张   ·   "+clock(r.time)+"   ·   间隔 "+config.interval+" 秒",101);
  const scale=Math.min(1110/pic.width,650/pic.height);
  c.drawImage(pic,(1200-pic.width*scale)/2,126,pic.width*scale,pic.height*scale);
  line($("hint").textContent,821);
  line("人数曲线    黄色：总人数 "+r.total+"    蓝色：参与判断 "+(r.quiet?0:r.count)+"    红点：提示触发",870,23);
  c.drawImage(plot,45,890,1110,302);
  line("人工复核："+(decision()?.decision||"待复核")+"    ·    仅作辅助提示，不自动定性或处置",1250,24,"#fde68a");
  line("时间按输入的首张时间和间隔推算。围聚仅表示同一位置持续有人群，不跟踪个人。",1290,21,"#9eb3d6");
  const a=document.createElement("a");a.download="聚集复核-"+seriesId+"-"+(index+1)+".png";a.href=out.toDataURL();a.click();
};
function upload(files){load([...files].sort((a,b)=>a.name.localeCompare(b.name,"zh-CN",{numeric:true})));}
$("upload").onclick=()=>$("files").click();
$("files").onchange=e=>{upload(e.target.files);e.target.value="";};
document.ondragover=e=>e.preventDefault();
document.ondrop=e=>{e.preventDefault();upload(e.dataTransfer.files);};
scenes.forEach(([title,first,dt,exempt,folder="plaza"],i)=>{
  const b=document.createElement("button");b.className="btn sm";b.textContent=title;
  b.onclick=()=>load(Array.from({length:4},(_,j)=>"/sample_data/"+folder+"/"+pad(first+j)+".png"),i);
  $("tabs").append(b);
});
refreshLog();
fetch("/api/status").then(r=>r.json()).then(s=>{put("device",s.device.toUpperCase());$("tabs").firstChild.click();}).catch(()=>tell("请检查本机服务"));
