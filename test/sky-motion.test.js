import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { build } from 'esbuild';

const mocks = {
  './i18n.js': 'export const language=()=>"en"; export const t=s=>String(s);',
  './trails.js': 'export const selectedTrail=()=>({color:"#fff",planes:["#fff","#fff","#fff"]});',
  './companions.js': 'export const selectedCompanion=()=>({id:"swallow"});',
};
const compiled = await build({ entryPoints:['public/sky.js'], bundle:true, format:'cjs', write:false,
  plugins:[{name:'scene-boundaries',setup(builder){
    builder.onResolve({filter:/.*/},args=>args.path in mocks?{path:args.path,namespace:'mock'}:undefined);
    builder.onLoad({filter:/.*/,namespace:'mock'},args=>({contents:mocks[args.path]}));
  }}],
});
function scene() {
  const frames=[], nodes=new Map();
  const list=()=>{ const s=new Set();return {add:x=>s.add(x),remove:x=>s.delete(x),contains:x=>s.has(x),toggle(x,on){on?s.add(x):s.delete(x);}}; };
  const paint=new Proxy({}, {get:(target,key)=>target[key]??(key.startsWith('create')?()=>({addColorStop(){}}):()=>{})});
  const node=id=>{
    if(!nodes.has(id))nodes.set(id,{style:{setProperty(){}},classList:list(),textContent:'',dataset:{},append(){},setAttribute(){},addEventListener(){},getContext:()=>paint,getBoundingClientRect:()=>({left:150,top:200,width:100,height:150}),offsetWidth:100,offsetLeft:150});
    return nodes.get(id);
  };
  const media={matches:false};
  const context=vm.createContext({module:{exports:{}},document:{documentElement:node('root'),body:node('body'),hidden:false,getElementById:node,createElement:()=>node(Math.random())},matchMedia:()=>media,innerWidth:390,innerHeight:844,devicePixelRatio:1,visualViewport:null,Image:class{complete=false;},performance:{now:()=>1000},addEventListener(){},requestAnimationFrame:callback=>frames.push(callback),setTimeout:()=>1,clearTimeout(){},getComputedStyle:()=>({})});
  vm.runInContext(compiled.outputFiles[0].text,context);
  return {node,media,setFlight:context.module.exports.setFlight,frame(time){const pending=frames.splice(0);pending.forEach(callback=>callback(time));}};
}

test('calmer mode cancels a queued burst and never rewinds settled altitude when restored',()=>{
  const s=scene();s.setFlight({mode:'reveal',altitude:500,gain:500});
  s.node('root').classList.add('calmer-sky');s.frame(1600);
  assert.equal(s.node('body').classList.contains('is-climbing'),false);
  assert.equal(s.node('altitude').textContent,'500');
  s.node('root').classList.remove('calmer-sky');s.frame(1800);
  assert.equal(s.node('altitude').textContent,'500');
});

test('system reduced motion applies to a gain without a manual preference',()=>{
  const s=scene();s.media.matches=true;s.setFlight({mode:'reveal',altitude:1000,gain:1000});s.frame(1600);
  assert.equal(s.node('altitude').textContent,'1,000');
  assert.equal(s.node('body').classList.contains('is-climbing'),false);
});
