const fs=require("fs"),sharp=require(process.env.SHARP);const [,,a,b,dir]=process.argv;const A=JSON.parse(fs.readFileSync(a)),B=JSON.parse(fs.readFileSync(b));
const n=(h)=>h?.replace(/localhost:300\d/g,"").replace(/\$ACTION[^"]*"/g,'"').replace(/id="_r_[^"]*"/g,"").replace(/value="[^"]{30,}"/g,"");
(async()=>{let t=0,html=0,px=0;for(const k of Object.keys(A)){if(!B[k])continue;t++;const same=n(A[k].html)===n(B[k].html);if(same)html++;
const i=k.lastIndexOf("-"),f=(m)=>`${dir}/${m}-${k}.jpg`;const [x,y]=await Promise.all(["base","eteinte"].map((m)=>sharp(f(m)).raw().toBuffer({resolveWithObject:true})));
let d=-1;if(x.info.height===y.info.height){d=0;for(let j=0;j<x.data.length;j++)if(Math.abs(x.data[j]-y.data[j])>12)d++}if(d===0)px++;if(!same||d)console.log(k,"html",same,"pixels",d)}
console.log(t,"comparés, html identique",html,"image identique",px)})()
