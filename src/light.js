import { Vector3 } from 'three'
import { LENGTH, SEA, WIDTH } from './road.js'
import { passes } from './passes.js'
import { detailMap, jerseyMap } from './art.js'
import { islets } from './landmarks.js'

export const haze = { density: .00071, color: [.225, .288, .38], sunGlow: .088 }
export const sunlight = [3.92, 2.73, 1.59]

// Intersect the actual viewing ray with the sea so that the distance to the
// wave field changes as the road drops from the headland to the beach.
export const sky = /* glsl */ `
  vec3 openWater(vec3 d, vec3 air) {
    float depth = (cameraPosition.y - (${SEA.toFixed(3)})) / max(.0001,-d.y);
    vec2 p = cameraPosition.xz + d.xz*depth;
    vec2 swell = p*vec2(.055,.175);
    // At altitude the distant chop is smaller than a pixel. Integrate the
    // glitter into a continuous reflection as each wave band disappears.
    float footprint = length(fwidth(swell));
    float detail = 1.-smoothstep(.24,1.92,footprint);
    float swellDetail = 1.-smoothstep(2.,16.,footprint);
    float strip = mix(.5,noise(swell*vec2(.21,.114)-time*.083),swellDetail);
    float ripples = mix(.5,noise(swell*vec2(.65,.46)+strip*1.6+time*.18),
      1.-smoothstep(.75,5.2,footprint));
    float chop = noise(swell+time*.41)+.4*noise(swell*3.71-time*.61);
    float speckle = noise(swell*vec2(.53,2.8)+time*.34);
    float glint = mix(.19,.035+.28*strip+.96*smoothstep(.72,1.27,chop),detail);
    glint *= .19+.7*strip+1.35*ripples*ripples;
    float alignment = clamp(dot(normalize(d.xz),normalize(solar.xz)),0.,1.);
    float halo = pow(alignment,56.), core = pow(alignment,410.);
    float wash = 1.-smoothstep(.0,.35,abs(d.y+solar.y));
    vec3 blue = mix(vec3(.034,.091,.131),vec3(.037,.193,.206),smoothstep(.04,.54,-d.y));
    blue *= .61+.36*strip+.42*ripples+.35*detail*(chop-.7);
    blue += vec3(.29,.36,.4)*detail*smoothstep(1.32,1.68,chop+speckle*.41);
    blue += vec3(.092,.119,.162)*exp(d.y*9.);
    float reef=8.;
    ${islets.map(([x, z, size]) => `reef=min(reef,length(p-vec2(${x}.,${z}.))/${size}.);`).join('\n    ')}
    if(reef<3.){
      float shoal=1.-smoothstep(1.3,2.95,reef);
      float foam=smoothstep(.72,1.42,chop+.37*speckle);
      blue=mix(blue,vec3(.11,.38,.35),shoal*.48);
      blue+=vec3(.82,.88,.86)*foam*shoal;
    }
    // The sea is part of the sky pass. Apply the same aerial perspective
    // as the headlands, including the forward scatter near the sun.
    float phase=1./(1.+8.*max(0.,1.-dot(d,solar)));
    vec3 mist=vec3(${haze.color})+vec3(${sunlight})*${haze.sunGlow}*phase*phase;
    blue=mix(mist,blue,exp(-depth*${haze.density}));
    blue=mix(blue,air,.74*exp(d.y*24.));
    return blue + vec3(1.,.752,.461)*wash*(halo*(.093+1.14*glint)+core*glint*11.);
  }

  vec3 atmosphere(vec3 d) {
    float h=max(.0,d.y), gap=length(d-solar);
    float glow=1./(1.+gap*gap*6.);
    vec3 air=mix(vec3(.58,.65,.735),vec3(1.43,.822,.351),glow);
    if(d.y<0.)return openWater(d,air);
    vec3 dome=mix(vec3(.027,.199,.412),air,exp(-h*9.2));
    vec3 clouds=skyRadiance(d);
    vec3 rgb=mix(dome,clouds*vec3(.73,.9,1.04),.49);
    rgb+=vec3(.45,.24,.086)*glow*glow+vec3(2.4,1.22,.55)*exp(-gap*12.);
    rgb+=vec3(15.,10.,5.)*(1.-smoothstep(.015,.018,gap));
    return rgb;
  }`

export function materials() {
  const underVans = passes.filter(p => p.kind === 'van').map(p => {
    const center = (p.start + p.end) / 2
    return `if(abs(uv.y-${center.toFixed(2)})<3.){
      vec2 q=abs(uv-vec2(${p.x},${center.toFixed(2)}))-vec2(.65,1.97);
      base*=.26+.74*smoothstep(-.1,.55,length(max(q,vec2(0.))));
    }`
  }).join('\n')
  return {
    types: { cutout: 19 },
    surfaces: [{ id: 20, texture: 'banner', roughness: .8 }],
    shader: {
      uniforms: {
        uDetail: { value: detailMap() }, uJersey: { value: jerseyMap() },
        uRival: { value: 0 }, uSkid: { value: new Vector3() },
      },
      fragment: /* glsl */ `
      uniform sampler2D uDetail, uJersey;
      uniform float uRival;
      uniform vec3 uSkid;
      float sunKey(vec3 p,vec3 n){
        #ifdef SURFACE_HDR
          return visible(p,n);
        #else
          return .85;
        #endif
      }
      vec3 key(){
        #ifdef SURFACE_HDR
          return sunlight;
        #else
          return vec3(3.2,1.98,.94);
        #endif
      }
      vec3 fill(vec3 n){
        return vec3(.252,.31,.395)*(.76+.24*n.y)+vec3(.127,.083,.051)*(.5-.5*n.y);
      }
      float stripe(float x, float w) {
        float aa=fwidth(x)*.52+.0004;
        return 1.-smoothstep(w-aa,w+aa,abs(x));
      }
      vec4 stoneField(vec3 p,vec3 n){
        vec3 w=n*n;
        w*=w;
        w/=max(.001,w.x+w.y+w.z);
        return texture(uDetail,p.zy)*w.x + texture(uDetail,p.xz)*w.y + texture(uDetail,p.xy)*w.z;
      }
      vec3 sandstone(vec3 p,vec3 n,vec3 color){
        // Tilt the bedding planes through the cut. The same stone crosses
        // from the cliff onto the broken slabs at the edge of the road.
        float shift=texture(uDetail,p.xz*.052+p.y*.023).g;
        vec3 q=vec3(p.x,p.y+.27*p.z-.19*p.x,p.z)+.68*shift;
        vec4 blocks=stoneField(q*vec3(.051,.097,.054),n);
        vec4 chips=stoneField(q*vec3(.198,.251,.175),n);
        vec3 grain=stoneField(q*.68,n).rgb;
        float seams=1.-smoothstep(.064,.33,blocks.a+.53*(chips.g-.49));
        float cuts=1.-smoothstep(.095,.33,chips.a+.19*(grain.r-.3));
        float stain=smoothstep(.22,.47,.77*blocks.r+.23*chips.r);
        float ledge=smoothstep(.18,.65,blocks.a)+.21*blocks.g;
        float height=.168*ledge+.061*chips.a+.037*grain.r+.018*grain.g;
        vec3 normal=bump(n,height);
        float facing=max(.0,dot(normal,sun));
        float shade=(1.-.83*seams)*(1.-.57*cuts)*(.37+.69*chips.g+.41*grain.g);
        vec3 tint=mix(vec3(.69,.66,.65),vec3(1.34,1.52,1.72),stain);
        float dirt=smoothstep(.54,.87,n.y)*smoothstep(.37,.54,blocks.g);
        vec3 rock=mix(color*tint,vec3(.218,.134,.055),dirt);
        float keyLight=sunKey(p,n)*smoothstep(-.26,.24,dot(n,sun));
        return rock*shade*(fill(normal)+key()*keyLight*facing);
      }
      // The short streak of urethane visible in the chase view runs
      // along the direction of travel, across the sideways wheel.
      float streak(vec2 delta){
        float along=dot(delta,uSkid.xz);
        float across=abs(dot(delta,vec2(-uSkid.z,uSkid.x)));
        return (1.-smoothstep(.012,.035,across))*smoothstep(-.02,.04,along)
          *(1.-smoothstep(.35,1.85,along));
      }
      vec3 asphalt(vec3 p, vec3 n, vec3 v, vec2 uv) {
        float distanceToEye=length(cameraPosition-p);
        vec3 chips=texture(uDetail,uv*vec2(.52,.47)).rgb;
        vec3 worn=texture(uDetail,uv*vec2(.138,.072)).rgb;
        float large=noise(uv*vec2(.93,.22));
        float grit=chips.b-.5;
        float side=abs(uv.x);
        float edge=side-${WIDTH.toFixed(2)}+(chips.g-.5)*.24+(worn.r-.5)*.25;
        float shoulder=smoothstep(-.045,.04,edge);
        float tire=smoothstep(.22,.6,abs(side-2.06))*(1.-smoothstep(.95,1.48,abs(side-2.06)));
        float fine=mix(.5,chips.r,1.-smoothstep(11.,48.,distanceToEye));
        vec3 base=mix(vec3(.113,.112,.119),vec3(.35,.235,.127),shoulder);
        base*=.69+.38*large+.27*worn.g+.13*worn.r+.66*grit+(fine-.5)*.27-.159*tire;
        float wear=noise(uv*vec2(.31,.094));
        float crack=uv.x-2.86+.157*noise(uv.yy*.94)+.36*noise(uv.yy*.188)+.086*chips.r;
        float tar=stripe(crack,.012)*smoothstep(.25,.68,noise(vec2(.13*uv.y,8.)));
        float seam=texture(uDetail,uv*vec2(.123,.078)+.008*worn.r).a;
        float cracks=(1.-smoothstep(.12,.28,seam))*smoothstep(.54,.78,wear);
        base*=1.-.76*tar-.37*cracks;
        float distress=smoothstep(.12,.48,.56+.42*grit+(worn.r-.52)*.79+(fine-.55)*.34);
        // Broken paint, verge rumble strips and recessed studs provide
        // short, regular intervals of motion right beside the wheels.
        float dash=1.-smoothstep(.0,.08,mod(uv.y,7.)-4.9);
        float center=stripe(side-.12,.056)*mix(dash,1.,step(uv.x,0.));
        float nearRoad=1.-smoothstep(18.,47.,distanceToEye);
        float beat=abs(fract(uv.y/1.82)-.5);
        float groove=1.-smoothstep(.076,.097,beat);
        float strip=stripe(side-3.98,.242)*nearRoad*groove;
        base*=1.-.52*strip;
        float stud=stripe(side,.059)*stripe(mod(uv.y,5.5)-2.75,.074)*nearRoad;
        base=mix(base,vec3(1.,.51,.017),stud);
        float margin=stripe(side-4.087,.078);
        float line=max(center,margin)*distress;
        vec3 paint=mix(vec3(.985,.525,.035),vec3(.88,.82,.706),margin);
        if(abs(uv.y-${LENGTH}.0)<.85&&side<4.2) {
          float check=mod(floor(uv.x*3.)+floor((uv.y+.5)*3.),2.);
          line=distress;
          paint=abs(uv.y-${LENGTH}.0)>.5 ? vec3(.93,.119,.022):mix(vec3(.022),vec3(.86),check);
        }
        base=mix(base,paint,line*(.89-.29*strip));
        if(uSkid.y>.01 && distanceToEye<6.){
          float trace=0.;
          for(int i=2;i<6;i++) trace+=streak(groundTransforms[i][3].xz-p.xz);
          base+=vec3(.119,.058,.033)*uSkid.y*trace*(.18+.48*chips.g+.41*grit-.16*line);
        }
        ${underVans}
        vec3 normal=bump(n,.00135*grit+.001*chips.g+.0022*worn.g-.003*cracks);
        float keyLight=sunKey(p,n);
        float sunlit=max(.0,dot(normal,sun));
        vec3 halfVector=normalize(sun+v);
        float spec=pow(max(0.,dot(halfVector,normal)),49.);
        float reflectance=.04+.38*pow(1.-clamp(dot(n,v),.0,1.),3.);
        vec3 shadow=base*fill(n)*groundVisibility(p);
        vec3 direct=keyLight*key()*(base*sunlit + spec*reflectance*(.54+.25*tire+grit*.65)*(1.-.9*shoulder));
        return shadow+direct;
      }

      bool shadeSurface(float id, vec3 p, vec3 n, vec3 v, vec3 color, vec2 uv, out vec3 rgb) {
        bool rival=id>=24.;
        if(rival){
          // Screen-space coverage keeps the silhouette legible through a pass.
          float coverage=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          if(coverage>=uRival) discard;
          id-=16.;
        }
        if(id==19.){
          vec4 plant=texture(cutoutMap,uv);
          if(plant.a<.45)discard;
          float height=fract(uv.y*2.);
          float shadow=.44+.56*smoothstep(.0,.32,height);
          vec3 diffuse=fill(n)+key()*sunKey(p,n)*(.27+.34*abs(dot(n,sun)));
          rgb=diffuse*plant.rgb*shadow;
          return true;
        }
        if(id==16.){
          rgb=asphalt(p,n,v,uv);
          return true;
        }
        if(id==15.){
          if(p.y<${SEA.toFixed(3)})discard;
          vec2 hill=p.xz+.48*p.y;
          vec3 slope=texture(uDetail,hill*.0028).rgb;
          vec3 brush=texture(uDetail,hill*.019).rgb;
          float patchwork=.45*slope.g+.19*brush.r+.36*brush.g;
          float scrub=smoothstep(.43,.58,patchwork);
          float stone=1.-smoothstep(.28,.65,n.y+.29*(slope.r-.5));
          vec3 meadow=mix(vec3(.376,.235,.093),vec3(.049,.057,.024),scrub);
          vec3 base=mix(meadow,vec3(.218,.162,.126),stone);
          float relief=slope.g*2.7+brush.g*.69;
          vec3 normal=bump(n,relief);
          float sunlit=uv.x*max(0.,dot(normal,sun));
          float skyLight=.54+.5*max(0.,normal.y);
          rgb=base*(.48+.65*slope.r+.41*brush.b)*(skyLight*fill(n)+key()*sunlit);
          return true;
        }
        if(id==23.){
          rgb=color;
          return true;
        }
        if(id==22.){
          rgb=color*(.75+2.6*smoothstep(.22,.53,sin(time*8.15)));
          return true;
        }
        if(id==21.){
          vec2 uv0=vec2(p.x+p.z,p.y)*vec2(.86,2.32);
          uv0.x+=.5*mod(floor(uv0.y),2.);
          vec2 joints=abs(fract(uv0)-.5);
          float seam=smoothstep(.43,.5,max(joints.x,joints.y));
          vec3 tile=texture(uDetail,uv0*.43).rgb;
          vec3 shade=color*(.71+.36*tile.g+.21*noise(floor(uv0))-.26*seam);
          vec3 normal=bump(n,.004*tile.g-.021*seam);
          rgb=shade*(fill(n)+key()*sunKey(p,n)*max(.0,dot(normal,sun)));
          return true;
        }
        if(id==17.){
          if(p.y<${SEA.toFixed(3)})discard;
          rgb=sandstone(p,n,color);
          return true;
        }
        if(id==18.){
          vec4 soil=texture(uDetail,p.xz*.166);
          vec4 grit=texture(uDetail,p.xz*1.21);
          vec3 normal=bump(n,.016*soil.g+.007*grit.a);
          vec3 base=color*(.27+.54*soil.g+.35*grit.a+.17*grit.b);
          rgb=base*(fill(n)+key()*sunKey(p,n)*max(.0,dot(normal,sun)));
          return true;
        }
        if(id==9. || id==10. || id==11.){
          bool jacket=id==10.;
          vec3 cloth=jacket ? texture(uJersey,vec2(.5*uv.x+(rival?.5:0.),uv.y)).rgb : color;
          vec3 nap=texture(uDetail,uv*vec2(2.,3.)).rgb;
          // Puckering around the hem and across the knee. Keep the pattern
          // in garment space so it stays wrapped around the moving joints.
          float fold=texture(uDetail,uv*vec2(1.13,5.3)+nap.g*.085).r;
          float crease=smoothstep(.35,.68,fold);
          float gathered=jacket ? 1.-smoothstep(.0,.48,uv.y) : 1.;
          float seam=id==9. ? stripe(abs(uv.x-.5)-.25,.006) : 0.;
          vec3 normal=bump(n,.00135*nap.g-.0038*crease*gathered+.0008*seam);
          float ndv=clamp(dot(normal,v),0.,1.);
          float ndl=dot(normal,sun);
          float direct=sunKey(p,n);
          float rim=pow(1.-ndv,3.);
          float flare=pow(max(.0,dot(-v,sun)),4.);
          float occlusion=1.-.39*crease*gathered-.31*seam;
          cloth*=occlusion*(.66+.44*nap.g+.21*nap.b);
          vec3 sky=vec3(.149,.177,.223)*(.88+.43*normal.y);
          vec3 bounce=vec3(.076,.046,.026)*(.5-.5*normal.y);
          vec3 light=sky+bounce+key()*direct*max(.0,ndl);
          float sheen=rim*(.013+.32*flare*direct)+.048*pow(max(.0,ndl),3.)*direct;
          rgb=cloth*light+vec3(1.,.79,.58)*sheen;
          return true;
        }
        if(id<12. || id>14.)return false;
        float facing=max(.0,dot(n,v));
        float rim=pow(1.-facing,3.);
        float highlight=pow(max(.0,dot(normalize(v+sun),n)),96.);
        float direct=sunKey(p,n);

        vec3 light=fill(n)+key()*direct*max(.0,dot(n,sun));
        vec3 reflected=reflect(-v,n);
        vec3 glint=mix(vec3(.07,.052,.044),vec3(.34,.55,.76),smoothstep(-.11,.27,reflected.y));
        glint+=vec3(1.13,.53,.176)*exp(-abs(reflected.y)*9.);
        glint+=key()*.68*pow(max(0.,dot(reflected,sun)),8.);
        rgb=light*color+key()*direct*highlight*.61;
        if(id==13.)rgb+=glint*vec3(.17,.37,.45)+rim*.49;
        else if(id==14.)rgb=.71*glint+.31*rgb;
        else rgb+=glint*(.076+rim*.58);
        return true;
      }`,
    },
  }
}
