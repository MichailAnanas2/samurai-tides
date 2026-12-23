/* Original illustrated vector artifacts, used both in the shop and on the shark.
   Coordinates are decorative game units: left base=0, emitting tip=100, axis y=0. */
function paintWeaponArtifact(p,id,t=0,charge=0){
  const w=WEAPONS[id]||WEAPONS.repeater,c=w.color;
  const metal=p.createLinearGradient(0,-25,0,25);
  metal.addColorStop(0,'#fff1b7');metal.addColorStop(.27,'#b88b4e');metal.addColorStop(.60,'#6e4727');metal.addColorStop(1,'#312017');
  const jewel=p.createLinearGradient(0,-20,0,24);
  jewel.addColorStop(0,w.core);jewel.addColorStop(.32,c);jewel.addColorStop(1,'#193237');
  function path(d,fill=metal,stroke='#172123',line=2){const q=new Path2D(d);p.fillStyle=fill;p.fill(q);p.strokeStyle=stroke;p.lineWidth=line;p.stroke(q);}
  function line(d,color='#f2d8a6',width=2){p.strokeStyle=color;p.lineWidth=width;p.stroke(new Path2D(d));}
  function circle(x,y,r,fill=metal,stroke='#1a2528',width=2){p.beginPath();p.arc(x,y,r,0,Math.PI*2);p.fillStyle=fill;p.fill();p.strokeStyle=stroke;p.lineWidth=width;p.stroke();}
  function rim(x,y,r){circle(x,y,r,c,'#172123',2);circle(x,y,r*.40,w.core,'#f5e5b9',1.4);}
  p.save();p.lineCap='round';p.lineJoin='round';
  // Common strap and leather pad give the artwork a believable saddle attachment.
  path('M4 4 Q1 20 15 22 L30 18 L33 10 L24 7 Q15 17 10 7Z','#4c3326');
  line('M8 12 Q14 17 24 12','#c4a16e',2);
  switch(id){
    case 'repeater':
      path('M0 -10 L13 -16 L41 -16 L55 -9 L55 9 L39 17 L10 16 L0 7Z',metal);
      circle(25,5,12,'#9d6634');rim(25,5,7);
      for(const y of [-8,0,8]){path(`M42 ${y-3} L83 ${y-3} L96 ${y-4} L100 ${y-3} L100 ${y+3} L96 ${y+4} L83 ${y+3} L42 ${y+3}Z`,metal);circle(97,y,2.4,c);}
      line('M7 -10 L34 -12 L46 -8','#fff0b6');break;
    case 'harpoon':
      path('M0 -8 L21 -13 L55 -7 L84 -3 L83 4 L41 6 L12 11 L0 6Z',jewel);
      path('M17 9 L28 21 L47 15 L51 5Z',metal);
      line('M13 -2 L86 0','#dcf5ff',4);line('M16 2 L76 2','#597da2',2);
      path('M100 0 L87 -9 L90 -2 L75 0 L90 2 L87 9Z',jewel);rim(22,0,6);break;
    case 'beam':
      path('M0 -8 L35 -11 L61 -8 L85 -5 L94 -4 L100 0 L94 4 L85 5 L61 8 L35 11 L0 8Z','#255b61');
      for(const x of [9,32,65,84]){path(`M${x} -11 h6 v22 h-6Z`,metal);}
      path('M42 0 L53 -20 L65 0 L53 20Z',jewel);
      p.save();p.globalAlpha=.42+.52*charge;p.strokeStyle=c;p.lineWidth=2;for(let i=0;i<3;i++){p.beginPath();p.ellipse(53,0,21+i*4,7+i*5,t*.8+i,0,Math.PI*2);p.stroke();}p.restore();rim(97,0,3);break;
    case 'frost':
      path('M2 -8 L26 -15 L45 -8 L63 -3 L64 3 L44 9 L26 15 L3 9Z','#38566b');
      path('M42 0 Q64 -26 97 -22 L78 -9 L100 0 L78 9 L97 22 Q64 26 42 0Z',jewel);
      for(const y of [-14,0,14])line(`M47 0 Q70 ${y} 93 ${y}`,'#e8faff',2.2);
      rim(25,0,8);break;
    case 'bell':
      path('M0 -6 L14 -13 L37 -13 L48 -7 L48 7 L37 13 L14 13 L0 6Z','#74492c');
      path('M40 -8 Q58 -7 63 -17 L84 -20 Q91 -20 96 -11 L100 0 L96 11 Q91 20 84 20 L63 17 Q58 7 40 8Z',metal);
      p.beginPath();p.ellipse(94,0,7,16,0,0,Math.PI*2);p.fillStyle='#3d2a1f';p.fill();p.strokeStyle='#f8d27a';p.lineWidth=2.8;p.stroke();
      for(const y of [-10,0,10])line(`M63 ${y} L79 ${y*1.4}`,'#ffebae',1.8);
      rim(29,0,8);break;
    case 'storm':
      path('M0 -9 L14 -17 L47 -17 L59 -8 L59 8 L47 17 L14 17 L0 9Z','#503755');
      for(let i=0;i<5;i++){const x=17+i*7;path(`M${x} -19 h4 v38 h-4Z`,metal);}
      path('M57 -8 L70 -14 L77 -5 L91 -12 L100 0 L91 12 L77 5 L70 14 L57 8Z',jewel);
      line('M58 2 L69 -4 L75 4 L82 -3 L91 2','#f8e5ff',2.8);break;
    case 'coral':
      path('M0 -9 Q11 -14 34 -11 L55 -6 L60 4 Q28 17 9 13Z','#84423e');
      for(let i=0;i<5;i++){const y=-20+i*10;path(`M35 0 Q55 ${y-6} 77 ${y} L94 ${y/2} L79 ${y+6} Q54 ${y+8} 35 0Z`,jewel);}
      circle(35,0,11,metal);rim(35,0,6);path('M78 -4 L100 0 L78 4Z',jewel);break;
    case 'moon':
      path('M0 -9 L19 -14 L47 -10 L55 0 L47 10 L19 14 L0 9Z','#47516b');
      circle(34,0,15,metal);rim(34,0,9);
      path('M51 -13 Q72 -25 96 -15 Q78 -7 78 0 Q78 7 96 15 Q72 25 51 13 L64 0Z',jewel);
      line('M65 -14 Q80 -18 90 -15 M65 14 Q80 18 90 15','#fff7e1',2);
      path('M77 -3 L100 0 L77 3Z',metal);break;
    case 'ink':
      path('M0 -6 L18 -11 L33 -7 L34 7 L18 13 L0 8Z',metal);
      circle(47,0,22,'#48304d');circle(47,0,18,jewel);circle(42,-6,5,'#fff2ff',c,1);
      path('M65 -13 L79 -17 L88 -12 L100 -4 L100 4 L88 12 L79 17 L65 13 L72 0Z',metal);
      line('M78 -10 Q89 -7 98 -4 M78 10 Q89 7 98 4',c,3);break;
    case 'phoenix':
      path('M0 -6 Q18 -20 43 -10 Q56 -23 75 -16 L67 -5 L100 0 L67 5 L75 16 Q56 23 43 10 Q18 20 0 6Z',metal);
      path('M16 0 Q35 -21 50 -19 L43 -8 L75 -4 L100 0 L75 4 L43 8 L50 19 Q35 21 16 0Z',jewel);
      line('M20 0 Q45 -7 68 -2 L96 0 M20 0 Q45 7 68 2','#fff4af',2.6);
      p.save();p.globalAlpha=.35+.65*charge;rim(43,0,7+charge*3);p.restore();break;
  }
  // Highlight, rivet and luminous outlet remain visible against dark water.
  circle(7,-5,2.2,'#e8c58b','#2e211b',1.2);
  p.save();p.shadowColor=c;p.shadowBlur=10;p.fillStyle=w.core;p.beginPath();p.ellipse(100,0,3,3.8,0,0,Math.PI*2);p.fill();p.restore();
  p.restore();
}
function paintWeaponFlash(p,id,recoil,t=0){
  const w=WEAPONS[id]||WEAPONS.repeater,f=Math.min(1,recoil*1.7);
  if(f<.03)return;
  p.save();p.translate(100,0);p.globalAlpha=f;p.globalCompositeOperation='lighter';p.lineCap='round';
  const len=id==='beam'||id==='phoenix'?46:26;
  const grad=p.createLinearGradient(0,0,len,0);grad.addColorStop(0,w.core);grad.addColorStop(.55,w.color);grad.addColorStop(1,'transparent');
  p.fillStyle=grad;p.beginPath();p.moveTo(0,-6*f);p.lineTo(len,0);p.lineTo(0,6*f);p.lineTo(7,0);p.closePath();p.fill();
  p.strokeStyle=w.core;p.lineWidth=2.4;
  for(const offset of [-.6,0,.6]){p.beginPath();p.moveTo(1,0);p.lineTo(20*f,offset*16*f);p.stroke();}
  p.shadowColor=w.color;p.shadowBlur=14;p.fillStyle=w.core;p.beginPath();p.arc(2,0,5*f,0,Math.PI*2);p.fill();p.restore();
}
function paintWeaponProjectile(p,id,age=0,r=10){
  const w=WEAPONS[id]||WEAPONS.repeater,c=w.color,core=w.core;
  p.save();p.lineJoin='round';p.lineCap='round';p.shadowColor=c;p.shadowBlur=10;
  function line(d,col,width){p.strokeStyle=col;p.lineWidth=width;p.stroke(new Path2D(d));}
  function path(d,fill,stroke=core,sw=1.6){const q=new Path2D(d);p.fillStyle=fill;p.fill(q);p.strokeStyle=stroke;p.lineWidth=sw;p.stroke(q);}
  function circle(x,y,rr,fill){p.fillStyle=fill;p.beginPath();p.arc(x,y,rr,0,Math.PI*2);p.fill();}
  switch(id){
    case 'repeater':
      line('M-35 0 L-4 0',c,6);circle(0,0,r*.72,core);break;
    case 'harpoon':
      line('M-54 0 L10 0',c,4);path('M20 0 L5 -7 L8 0 L5 7Z',core);line('M-41 0 L-49 -7 M-41 0 L-49 7',core,2);break;
    case 'beam':
      line('M-70 0 L12 0',c,17);line('M-66 0 L14 0',core,5);circle(14,0,6,core);break;
    case 'frost':
      line('M-23 0 L-7 0',c,3);path('M12 0 L1 -9 L-9 0 L1 9Z',c);line('M-8 0 L12 0 M1 -8 L1 8',core,1.8);break;
    case 'bell':
      for(let i=0;i<3;i++){p.globalAlpha=1-i*.23;p.strokeStyle=i===0?core:c;p.lineWidth=3.4-i*.6;p.beginPath();p.ellipse(-i*14,0,7+i*3,(r+5+i*3)*(1+.1*Math.sin(age*11)),0,0,Math.PI*2);p.stroke();}break;
    case 'storm':
      line('M-46 1 L-35 -9 L-22 7 L-12 -5 L0 5 L12 -3',c,8);line('M-46 1 L-35 -9 L-22 7 L-12 -5 L0 5 L12 -3',core,2.6);break;
    case 'coral':
      path('M13 0 L2 -4 L-2 -12 L-6 -3 L-14 0 L-6 3 L-2 12 L2 4Z',c);circle(0,0,3.5,core);break;
    case 'moon':
      p.rotate(age*11);path('M14 -16 Q-18 -16 -19 0 Q-18 18 14 16 Q-5 8 -5 0 Q-5 -8 14 -16Z',c);line('M14 -16 Q-18 -16 -19 0 Q-18 18 14 16',core,2.5);break;
    case 'ink':
      p.globalAlpha=.40;for(let i=0;i<3;i++)circle(-14-i*11,Math.sin(age*11+i)*6,10-i*2,c);p.globalAlpha=1;
      circle(0,0,r*.8,'#562c73');p.strokeStyle=c;p.lineWidth=3;p.beginPath();p.arc(0,0,r*.83,0,Math.PI*2);p.stroke();circle(4,-5,5,core);break;
    case 'phoenix':
      path('M15 0 Q-10 -17 -22 -7 L-53 -15 L-39 0 L-53 15 L-22 7 Q-10 17 15 0Z',c);path('M9 0 Q-9 -7 -36 0 Q-9 7 9 0Z',core,core,1);break;
  }
  p.restore();
}
