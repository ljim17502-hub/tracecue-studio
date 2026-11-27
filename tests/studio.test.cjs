const {test}=require("node:test");
const assert=require("node:assert/strict");
const {parseTranscript,parseCorrections,patchTranscript}=require("../vsum/studio_assets/studio.js");
const source=()=>parseTranscript({metadata:"retain",segments:[
  {start:.0234,end:4.1,text:"Use FrameFlo.",avg_logprob:-.3},
  {start:23,end:27,text:"FrameFlo is a different tool."},
  {start:31,end:34,text:"X plus X"}
]});
test("only approved segment copy changes; timestamp and original are retained",()=>{
  const doc=source();
  const terms=parseCorrections({files:[{corrections:[
    {sec:.023,surface:"FrameFlo",replacement:"FrameFlow",applied:true},
    {sec:23,surface:"FrameFlo",replacement:"FrameFlow",applied:true}
  ]}]},doc.segments);
  assert.equal(terms[0].decision,"pending");
  terms[0].decision="apply";
  terms[1].decision="keep";
  assert.deepEqual(patchTranscript(doc,terms),{...doc,segments:[{...doc.segments[0],text:"Use FrameFlow."},...doc.segments.slice(1)]});
  assert.equal(doc.segments[0].text,"Use FrameFlo.");
});
test("unmatched, repeated positions and duplicate timestamps cannot be applied",()=>{
  const doc=source();
  for(const input of [
    {sec:32,surface:"X",replacement:"Y"},
    {sec:31,surface:"X",replacement:"Y"},
    {sec:.023,surface:"Absent",replacement:"Y"}
  ]){
    const [term]=parseCorrections([input],doc.segments);
    assert.equal(term.seg,null);
    term.decision="apply";
    assert.throws(()=>patchTranscript(doc,[term]),/未定位/);
  }
  const [term]=parseCorrections([{sec:23,surface:"FrameFlo",replacement:"FrameFlow"}],[...doc.segments,doc.segments[1]]);
  assert.equal(term.seg,null);
});
test("malformed input is rejected and conflicting approved rules do not overwrite",()=>{
  const doc=source();
  assert.throws(()=>parseTranscript({segments:[{start:6,end:5,text:"x"}]}));
  assert.throws(()=>parseCorrections({files:[{},{}]},doc.segments));
  const terms=parseCorrections([{sec:23,surface:"FrameFlo",replacement:"FrameFlow"},{sec:23,surface:"FrameFlo",replacement:"FrameFloe"}],doc.segments);
  terms.forEach(t=>t.decision="apply");
  assert.throws(()=>patchTranscript(doc,terms),/冲突/);
});
test("multiple disjoint patches in a single segment use original offsets",()=>{
  const doc=parseTranscript([{start:0,end:5,text:"AAA and BBB"}]);
  const terms=parseCorrections([{sec:0,surface:"AAA",replacement:"A"},{sec:0,surface:"BBB",replacement:"BBBBB"}],doc.segments);
  terms.forEach(t=>t.decision="apply");
  assert.equal(patchTranscript(doc,terms).segments[0].text,"A and BBBBB");
});
