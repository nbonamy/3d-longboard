import { LENGTH, SEA, WIDTH } from './road.js'
import { passes } from './passes.js'
import { detailMap } from './art.js'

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
    vec3 blue = mix(vec3(.023,.102,.185),vec3(.041,.3,.365),smoothstep(.04,.51,-d.y));
    blue *= .61+.36*strip+.42*ripples+.35*detail*(chop-.7);
    blue += vec3(.29,.36,.4)*detail*smoothstep(1.32,1.68,chop+speckle*.41);
    blue += vec3(.092,.119,.162)*exp(d.y*9.);
    blue = mix(blue,air*vec3(.66,.79,.92),.68*exp(d.y*42.));
    return blue + vec3(1.,.557,.224)*wash*(halo*(.19+1.36*glint)+core*glint*9.6);
  }

  vec3 atmosphere(vec3 d) {
    float h=max(.0,d.y), gap=length(d-solar);
    float glow=1./(1.+gap*gap*6.);
    vec3 air=mix(vec3(.604,.59,.56), vec3(1.66,.606,.194),glow);
    if(d.y<0.)return openWater(d,air);
    vec3 dome=mix(vec3(.03,.213,.477),air,exp(-h*7.5));
    vec3 clouds=skyRadiance(d);
    vec3 rgb=mix(dome,clouds*vec3(.95,.94,.98),.38);
    rgb+=vec3(.53,.194,.036)*glow*glow+vec3(2.32,.81,.246)*exp(-gap*12.);
    rgb+=vec3(15.,10.,5.)*(1.-smoothstep(.018,.021,gap));
    // Layers of distant headlands taper out into the open sea.
    for(int i=0;i<3;i++){
      float k=float(i);
      vec2 q=d.xz*5.+k*34.;
      float hill=.087+.116*noise(q)+.051*noise(q*3.95)+.029*noise(q*10.4)
        +.013*noise(q*25.)+.003*noise(q*84.);
      float taper=smoothstep(-.4+.12*k,.41+.07*k,d.x);
      float ridge=hill*(1.-.218*k)*taper;
      vec3 rock=mix(vec3(.315,.30,.34),vec3(.054,.104,.129),k*.47);
      float dust=noise(q*3.7+h*16.)+.42*noise(q*18.+h*31.)+.19*noise(q*71.+h*105.);
      rock*=.75+.41*dust;
      rock+=air*(.095+glow*.21+.21*exp(-h*19.));
      rgb=mix(rgb,rock,(1.-smoothstep(ridge-.0013,ridge+.0013,h))*smoothstep(.01,.06,taper));
    }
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
    surfaces: [
      { id: 10, texture: 'kit', roughness: .8 },
      { id: 20, texture: 'banner', roughness: .8 },
      { id: 26, texture: 'blueKit', roughness: .8 },
    ],
    shader: {
      uniforms: { uDetail: { value: detailMap() }, uRival: { value: 0 } },
      fragment: /* glsl */ `
      uniform sampler2D uDetail;
      uniform float uRival;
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
        return vec3(.33,.406,.505)*(.76+.24*n.y)+vec3(.105,.068,.052)*(.5-.5*n.y);
      }
      float stripe(float x, float w) {
        float aa=fwidth(x)*.52+.0004;
        return 1.-smoothstep(w-aa,w+aa,abs(x));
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
        float crack=uv.x-2.86+.157*noise(uv.yy*.94)+.36*noise(uv.yy*.188)+.086*chips.r;
        float tar=stripe(crack,.012)*smoothstep(.25,.68,noise(vec2(.13*uv.y,8.)));
        base*=1.-.76*tar;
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
        ${underVans}
        vec3 normal=bump(n,.00135*grit+.001*chips.g+.0022*worn.g);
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
        if(id>=24.){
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
        if(id==17. || id==18.){
          if(p.y<${SEA.toFixed(3)})discard;
          vec2 plane=vec2(p.z+p.x*.72,p.y+p.x*.18+p.z*.083);
          vec2 uv0=id==18.?p.xz*.145:plane*vec2(.105,.166);
          vec3 a=texture(uDetail,uv0).rgb;
          vec3 b=texture(uDetail,uv0*3.17).rgb;
          float seam=plane.y*1.53 + 2.45*a.g + .55*b.r;
          float cleft=sin(seam*5.2+noise(p.xz*.87));
          float rock=smoothstep(.37,.63,a.r*.78+b.r*.22);
          if(id==17.)rock*=.24+.82*smoothstep(-1.,-.41,cleft);
          float strata = smoothstep(.44,.9,sin(seam)) * smoothstep(.24,.53,b.g);
          float detail=.53*a.r+.34*b.r+.13*b.b+(id==17.?.21*rock+.17*strata:.0);
          float relief=id==17.?.144:.021;
          vec3 normal=bump(n,relief*detail);
          float diffuse=max(0.,dot(normal,sun));
          vec3 base=color*(.35+.53*rock+.52*a.g+.24*b.b);
          if(id==17.)base*=mix(vec3(.81,.8,.82),vec3(1.09,1.03,.96),.5*(strata+a.g));
          base*=.7+.3*smoothstep(.08,.51,detail);
          rgb=base*(fill(n)+key()*sunKey(p,n)*diffuse);
          return true;
        }
        if(id<11. || id>14.)return false;
        float facing=max(.0,dot(n,v));
        float rim=pow(1.-facing,3.);
        float highlight=pow(max(.0,dot(normalize(v+sun),n)),id==11.?12.:96.);
        float direct=sunKey(p,n);

        vec3 light=fill(n)+key()*direct*max(.0,dot(n,sun));
        vec3 reflected=reflect(-v,n);
        vec3 glint=mix(vec3(.07,.052,.044),vec3(.34,.55,.76),smoothstep(-.11,.27,reflected.y));
        glint+=vec3(1.13,.53,.176)*exp(-abs(reflected.y)*9.);
        glint+=key()*.68*pow(max(0.,dot(reflected,sun)),8.);
        rgb=light*color+key()*direct*highlight*(id==11.?.018:.61);
        if(id==11.)rgb+=rim*(vec3(.11,.105,.094)+color*.126);
        else if(id==13.)rgb+=glint*vec3(.17,.37,.45)+rim*.49;
        else if(id==14.)rgb=.71*glint+.31*rgb;
        else rgb+=glint*(.076+rim*.58);
        return true;
      }`,
    },
  }
}
