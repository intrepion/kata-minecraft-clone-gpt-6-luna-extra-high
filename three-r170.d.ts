// Narrow type-checking boundary for the existing Three.js 0.170.0 import map.
declare module "three" {
  export class Vector3 { constructor(x?:number,y?:number,z?:number); x:number;y:number;z:number;set(x:number,y:number,z:number):this }
  export class Color { constructor(value?:number|string|Color);clone():Color;lerp(color:Color,alpha:number):this;copy(color:Color):this }
  class Euler { order:"XYZ"|"YZX"|"ZXY"|"XZY"|"YXZ"|"ZYX";set(x:number,y:number,z:number,order?:Euler["order"]):this }
  class Matrix4 { readonly elements:number[] }
  export class Object3D { position:Vector3;rotation:Euler;name:string;visible:boolean;frustumCulled:boolean;matrix:Matrix4;userData:Record<string,unknown>;updateMatrix():void;add(...objects:Object3D[]):this;remove(...objects:Object3D[]):this }
  export class Fog { constructor(color:Color,near?:number,far?:number);color:Color }
  export class Scene extends Object3D { background:Color|null;fog:Fog|null }
  export class PerspectiveCamera extends Object3D { constructor(fov?:number,aspect?:number,near?:number,far?:number);aspect:number;getWorldDirection(target:Vector3):Vector3;updateProjectionMatrix():void }
  export class HemisphereLight extends Object3D { constructor(sky?:number,ground?:number,intensity?:number) }
  export class DirectionalLight extends Object3D { constructor(color?:number,intensity?:number);intensity:number }
  export class Clock { getDelta():number }
  class BufferGeometry { readonly isBufferGeometry:true }
  export class BoxGeometry extends BufferGeometry { constructor(width?:number,height?:number,depth?:number) }
  export class EdgesGeometry extends BufferGeometry { constructor(geometry?:BufferGeometry,thresholdAngle?:number) }
  export class CanvasTexture { constructor(canvas:HTMLCanvasElement);magFilter:number;minFilter:number;colorSpace:string }
  interface BaseMaterialOptions { color?:number;transparent?:boolean;opacity?:number;depthTest?:boolean }
  class Material { readonly isMaterial:true }
  export class MeshStandardMaterial extends Material { constructor(options?:BaseMaterialOptions & {map?:CanvasTexture;roughness?:number;alphaTest?:number}) }
  export class MeshLambertMaterial extends Material { constructor(options?:BaseMaterialOptions) }
  export class LineBasicMaterial extends Material { constructor(options?:BaseMaterialOptions) }
  export class LineSegments extends Object3D { constructor(geometry?:BufferGeometry,material?:LineBasicMaterial) }
  export class InstancedMesh extends Object3D {
    constructor(geometry:BufferGeometry,material:Material|Material[],count:number);
    instanceMatrix:{needsUpdate:boolean};setMatrixAt(index:number,matrix:Matrix4):void;
  }
  export class WebGLRenderer {
    constructor(options:{canvas:HTMLCanvasElement;alpha?:boolean;antialias?:boolean;powerPreference?:WebGLPowerPreference});
    outputColorSpace:string;toneMapping:number;toneMappingExposure:number;
    setPixelRatio(ratio:number):void;setSize(width:number,height:number,updateStyle?:boolean):void;render(scene:Scene,camera:PerspectiveCamera):void;
  }
  export const SRGBColorSpace:string, ACESFilmicToneMapping:number, NearestFilter:number, NearestMipmapNearestFilter:number;
  export const MathUtils:{lerp(a:number,b:number,t:number):number;clamp(value:number,min:number,max:number):number;smoothstep(value:number,min:number,max:number):number};
}
