"use strict";
(function (scope) {
  const asArray = (value, key) => Array.isArray(value) ? value : value && value[key];
  function parseTranscript(obj) {
    const values = asArray(obj,"segments");
    if (!Array.isArray(values) || !values.length || values.length > 50000) throw Error("需要 1–50000 条 segments。");
    values.forEach((s,i) => {
      if (!s || typeof s.text !== "string" || !Number.isFinite(s.start) || !Number.isFinite(s.end) || s.start < 0 || s.end < s.start) throw Error("第 " + (i+1) + " 段的文本或时间无效。");
    });
    return Array.isArray(obj) ? {segments:values} : obj;
  }

  function locate(text, surface) {
    const positions = [];
    for (let at=text.indexOf(surface); at>=0 && positions.length<2; at=text.indexOf(surface,at+1)) positions.push(at);
    return positions;
  }

  function parseCorrections(obj, segments) {
    const direct = asArray(obj,"corrections");
    const nested = obj && (obj.files || obj.results);
    if (!direct && (!Array.isArray(nested) || nested.length !== 1)) throw Error("需要单份逐字稿的 corrections.json；批量结果请分别导入。");
    const entries = direct || (nested[0] && nested[0].corrections);
    if (!Array.isArray(entries) || entries.length > 5000) throw Error("术语候选无效，或超过 5000 条。");
    const starts = new Map();
    segments.forEach((seg,i) => {
      const key = Math.round(seg.start * 1000);
      if (!starts.has(key)) starts.set(key,[]);
      starts.get(key).push(i);
    });
    const seen = new Set();
    return entries.map((c,i) => {
      if (!c || typeof c.surface !== "string" || !c.surface || typeof c.replacement !== "string" || !c.replacement || c.surface === c.replacement) throw Error("第 " + (i+1) + " 条术语候选无效。");
      const candidates = Number.isFinite(c.sec) ? starts.get(Math.round(c.sec * 1000)) || [] : [];
      let seg = candidates.length === 1 ? candidates[0] : null;
      let matches = seg === null ? [] : locate(segments[seg].text,c.surface);
      if (matches.length !== 1) seg = null;
      const item = {index:i,seg,start:matches.length===1?matches[0]:null,sec:Number.isFinite(c.sec)?c.sec:null,surface:c.surface,replacement:c.replacement,confidence:c.confidence,evidence:typeof c.evidence === "string"?c.evidence:c.source === "ocr"?"画面 OCR 候选，需回看原片":"词表候选，需核对上下文",decision:"pending"};
      const key=JSON.stringify([item.sec,item.surface,item.replacement]);
      if (seen.has(key)) return null;
      seen.add(key);
      return item;
    }).filter(Boolean);
  }

  function patchTranscript(source, items) {
    const bySegment = new Map();
    for (const item of items) {
      if (item.decision !== "apply") continue;
      if (item.seg === null || item.start === null) throw Error("有候选未定位到唯一原句。");
      if (!bySegment.has(item.seg)) bySegment.set(item.seg,[]);
      bySegment.get(item.seg).push(item);
    }
    return {...source, segments:source.segments.map((seg,i) => {
      const patches = bySegment.get(i);
      if (!patches) return {...seg};
      let text = seg.text, before = seg.text.length;
      for (const patch of patches.slice().sort((a,b) => b.start-a.start)) {
        const end = patch.start + patch.surface.length;
        if (end > before || seg.text.slice(patch.start,end) !== patch.surface) throw Error("同一处候选有冲突，请只确认一条。");
        text = text.slice(0,patch.start) + patch.replacement + text.slice(end);
        before = patch.start;
      }
      return {...seg,text};
    })};
  }

  if (typeof module !== "undefined" && module.exports) module.exports = {parseTranscript,parseCorrections,patchTranscript};
  if (typeof document === "undefined") return;

  const $ = id => document.getElementById(id), view=$("view"), player=$("player");
  let doc=null, terms=[], section="transcript", mediaURL=null, mediaReady=false, readToken=0, correctionsToken=0;
  const status=(message,error=false)=>{ $("status").textContent=message; $("status").classList.toggle("error",error); };
  const time = sec => {
    const ms = Math.max(0,Math.round(sec*1000)), total=Math.floor(ms/1000);
    return String(Math.floor(total/60)).padStart(2,"0")+":"+String(total%60).padStart(2,"0")+"."+String(ms%1000).padStart(3,"0");
  };
  function make(tag,className="",value="") {
    const el=document.createElement(tag);
    if(className)el.className=className;
    el.textContent=value;
    return el;
  }
  function stamp(sec) {
    if(sec===null)return make("span","hint","未知时间");
    const button=make("button","stamp",time(sec)); button.type="button";
    button.setAttribute("aria-label","定位 "+time(sec));
    button.onclick=()=>{
      if(!mediaReady){status("时间点 "+time(sec)+"。请先载入同源音频或视频。");return;}
      if(Number.isFinite(player.duration) && sec>=player.duration){status("该时间点超出媒体长度，请核对是否为同一素材。",true);return;}
      player.currentTime=sec; $("clock").textContent=time(sec); status("已定位 "+time(sec));
    };
    return button;
  }
  function count() {
    $("total").textContent=doc?doc.segments.length:0; $("pending").textContent=terms.filter(t=>t.decision==="pending").length;
    $("approved").textContent=terms.filter(t=>t.decision==="apply").length; $("term-count").textContent=terms.length;
    $("download").disabled=!doc; $("corrections").disabled=!doc;
    $("transcriptTab").setAttribute("aria-pressed",section==="transcript");
    $("termsTab").setAttribute("aria-pressed",section==="terms");
  }
  function render() {
    count(); view.replaceChildren();
    const q=$("query").value.trim().toLocaleLowerCase();
    const entries=section==="transcript"?(doc?doc.segments.map(s=>({value:s,key:s.text})):[]):terms.map(t=>({value:t,key:t.surface+" "+t.replacement+" "+t.evidence}));
    const visible=entries.filter(e=>e.key.toLocaleLowerCase().includes(q));
    if(!visible.length){
      view.append(make("div","empty",q?"没有符合搜索的行。":section==="terms"?"暂无术语候选。先导入逐字稿，再导入 corrections.json。":"先打开 segments.json，或载入右上角的演示。"));
      return;
    }
    const list=make("ul");
    for(const {value:v} of visible.slice(0,500)){
      if(section==="transcript"){
        const li=make("li","row"); li.append(stamp(v.start),make("span","copy",v.text)); list.append(li); continue;
      }
      const li=make("li","termRow"), left=make("div"), title=make("strong","",v.surface+" → "+v.replacement);
      left.append(title,make("span","hint",v.evidence),v.seg===null?make("span","hint","未定位到唯一原句，只可标记复核。"):make("span","hint","原句："+doc.segments[v.seg].text));
      if(v.sec!==null)left.append(stamp(v.sec)); li.append(left);
      const label=make("label","","处理"), select=make("select");
      select.setAttribute("aria-label","处理 "+v.surface+" "+(v.sec===null?"":time(v.sec)));
      for(const [key,name] of [["pending","待核"],["apply","确认修改"],["keep","保留原文"]]){
        const opt=make("option","",name);opt.value=key;opt.disabled=key==="apply"&&v.seg===null;select.append(opt);
      }
      select.value=v.decision;
      select.addEventListener("change",()=>{v.decision=select.value;count();});
      label.append(select);li.append(label);list.append(li);
    }
    view.append(list);
    if(visible.length>500)view.append(make("p","empty","只显示前 500 行。搜索可缩小范围。"));
  }

  async function loadJSON(file) {
    if(file.size>20*1024*1024)throw Error("JSON 文件最大 20 MB。");
    return JSON.parse((await file.text()).replace(/^\uFEFF/,""));
  }
  function showSection(next){section=next;render();view.scrollTop=0;}
  $("transcriptTab").onclick=()=>showSection("transcript");
  $("termsTab").onclick=()=>showSection("terms");
  $("query").oninput=()=>{render();view.scrollTop=0;};
  $("segments").onchange=async e=>{
    const file=e.target.files[0];e.target.value="";if(!file)return;
    const tid=++readToken;
    try{
      const data=parseTranscript(await loadJSON(file)); if(tid!==readToken)return;
      const detached=doc!==null&&mediaURL!==null;
      if(detached)clearMedia();
      ++correctionsToken; doc=data;terms=[];$("query").value="";showSection("transcript");
      status("已打开 "+file.name+" · "+doc.segments.length+" 段"+(detached?"。已移除上一个音视频，请重新选择同源文件。":""));
    }catch(err){if(tid===readToken)status("未能打开逐字稿："+err.message,true);}
  };
  $("corrections").onchange=async e=>{
    const file=e.target.files[0];e.target.value="";if(!file||!doc)return; const current=doc, cid=++correctionsToken;
    try{
      const next=parseCorrections(await loadJSON(file),current.segments); if(doc!==current||cid!==correctionsToken)return;
      terms=next;$("query").value="";showSection("terms");status("已导入 "+terms.length+" 条候选。没有改动原始文件。");
    }catch(err){if(doc===current&&cid===correctionsToken)status("未能导入术语："+err.message,true);}
  };
  function clearMedia(){
    mediaReady=false;player.pause();player.removeAttribute("src");player.load();
    if(mediaURL){URL.revokeObjectURL(mediaURL);mediaURL=null;}
    player.hidden=true;$("filename").textContent="";$("clock").textContent=time(0);
  }
  $("media").onchange=e=>{
    const file=e.target.files[0];e.target.value="";if(!file)return;
    clearMedia();mediaURL=URL.createObjectURL(file);player.src=mediaURL;player.hidden=false;
    $("filename").textContent=file.name;status("正在打开本地媒体…");
  };
  player.onloadedmetadata=()=>{
    if(!mediaURL||player.currentSrc!==mediaURL||player.readyState<1)return;
    mediaReady=true;status("媒体已载入，可点时间戳回听。");
  };
  player.onerror=()=>{if(mediaURL){mediaReady=false;status("浏览器无法播放这份文件；可改用常见的 MP4、WebM 或 WAV。",true);}};
  player.ontimeupdate=()=>$("clock").textContent=time(player.currentTime);
  $("demo").onclick=()=>{
    ++readToken;++correctionsToken;clearMedia();
    doc={segments:[
      {start:0,end:4.2,text:"今天先看一张幻灯片，打开 FrameFlo 的时间线。"},
      {start:5,end:9,text:"对着画面检查工具名，不要把每个相似词都自动替换。"},
      {start:14,end:17.5,text:"这里的 KeyLite 发音没有听清，先标成待核。"},
      {start:23,end:27,text:"另一个工具确实叫 FrameFlo，这一处保留原文。"}
    ]};
    terms=parseCorrections([
      {sec:0,surface:"FrameFlo",replacement:"FrameFlow",evidence:"演示幻灯片 / FRAMEFLOW"},
      {sec:14,surface:"KeyLite",replacement:"KeyLight",evidence:"演示：画面模糊，证据不足"},
      {sec:23,surface:"FrameFlo",replacement:"FrameFlow",evidence:"演示：另一工具的拼写确为 FrameFlo"}
    ],doc.segments);$("query").value="";showSection("transcript");status("演示素材为合成转写，不含音视频。可试用术语审核和本地导出。");
  };
  $("download").onclick=()=>{
    try {
      const report=patchTranscript(doc,terms);
      const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)+"\n"],{type:"application/json;charset=utf-8"}));
      const a=document.createElement("a");a.href=url;a.download="segments.reviewed.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
      status("已导出独立副本。仅定位明确且已确认的候选会修改。");
    }catch(err){status("未导出："+err.message,true);}
  };
  const ctx=$("wave").getContext("2d");
  if(ctx){
    ctx.fillStyle="#a8f2c7";
    for(let i=0;i<61;i++){const h=5+Math.abs(Math.sin(i*1.73)*Math.cos(i*.13))*50; ctx.globalAlpha=.25+i/112;ctx.fillRect(i*5,32-h/2,2,h);}
  }
  render();
})(typeof globalThis === "object" ? globalThis : this);