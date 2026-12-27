import bpy, math, json, os, random
from mathutils import Vector
from math import sin,cos,pi
root=os.path.abspath(os.environ.get('BRAID_AIR_BAKE','air-bake'));out=root+'/air/chute';os.makedirs(out,exist_ok=True)
def mat(name,c,cloth=False):
 m=bpy.data.materials.new(name);m.diffuse_color=(*c,1);m.use_nodes=True
 nt=m.node_tree; p=nt.nodes.get('Principled BSDF'); p.inputs['Base Color'].default_value=(*c,1);p.inputs['Roughness'].default_value=.94
 if cloth:
  tex=nt.nodes.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=53;tex.inputs['Detail'].default_value=4;tex.inputs['Roughness'].default_value=.7
  ramp=nt.nodes.new('ShaderNodeValToRGB');ramp.color_ramp.elements[0].position=.2;ramp.color_ramp.elements[0].color=(*(v*.66 for v in c),1);ramp.color_ramp.elements[1].position=.82;ramp.color_ramp.elements[1].color=(*(min(1,v*1.23) for v in c),1)
  nt.links.new(tex.outputs['Fac'],ramp.inputs[0]);nt.links.new(ramp.outputs[0],p.inputs['Base Color'])
  bump=nt.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.18;bump.inputs['Distance'].default_value=.015;nt.links.new(tex.outputs['Fac'],bump.inputs['Height']);nt.links.new(bump.outputs[0],p.inputs['Normal'])
 return m
def curve(name,pts,m,w):
 cu=bpy.data.curves.new(name,'CURVE');cu.dimensions='3D';cu.resolution_u=12;cu.bevel_depth=w;cu.bevel_resolution=2
 s=cu.splines.new('POLY');s.points.add(len(pts)-1)
 for p,v in zip(s.points,pts):p.co=(*v,1)
 ob=bpy.data.objects.new(name,cu);bpy.context.collection.objects.link(ob);ob.data.materials.append(m);return ob
def setup():
 s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.samples=24;s.cycles.use_denoising=False;s.render.resolution_x=256;s.render.resolution_y=256;s.render.resolution_percentage=100;s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGBA';s.render.film_transparent=True;s.view_settings.view_transform='Standard'
 s.world=bpy.data.worlds.new('sky');s.world.use_nodes=True;s.world.node_tree.nodes.get('Background').inputs[0].default_value=(.76,.82,.94,1);s.world.node_tree.nodes.get('Background').inputs[1].default_value=.45
 bpy.ops.object.camera_add(location=(0,0,12),rotation=(0,0,pi));s.camera=bpy.context.object;s.camera.data.type='ORTHO';s.camera.data.ortho_scale=5.8
 for loc,power,size in [((-3,-5,8),730,5),((4,3,7),200,6)]:
  bpy.ops.object.light_add(type='AREA',location=loc);ob=bpy.context.object;ob.data.energy=power;ob.data.size=size;ob.rotation_euler=(-ob.location).to_track_quat('-Z','Y').to_euler()
def render(path):
 bpy.context.scene.render.filepath=path;bpy.ops.render.render(write_still=True)
def canopy(faction,rx,ry,i):
 c=(.38,.39,.23) if faction=='us' else (.64,.63,.44)
 mats=[mat('cloth_%d'%j,tuple(min(.9,max(.05,v*(1+(.10*sin(j*2.4))))) for v in c),True) for j in range(12)]
 seam=mat('seam',tuple(v*.63 for v in c));rim=mat('hem',tuple(v*.78 for v in c));lines=mat('cord',(.66,.60,.43) if faction=='us' else (.62,.58,.46))
 n=144; rings=24;verts=[];faces=[];N=12;R=2.35
 def P(t,a):
  scallop=1-.055*cos(N*a);rad=R*t*(1-(.055*cos(N*a))*t*t)
  z=1.0+(.88*(1-t*t)**.63)*(0.8+0.2*min(rx,ry)) + (.075*sin(N*a+.15)*sin(pi*t)+.035*sin(31*a+4*t)*t*t)
  return (rx*rad*cos(a),ry*rad*sin(a),z)
 for j in range(rings+1):
  t=.057+(1-.057)*j/rings
  for k in range(n):verts.append(P(t,2*pi*k/n))
 for j in range(rings):
  for k in range(n):faces.append((j*n+k,j*n+(k+1)%n,(j+1)*n+(k+1)%n,(j+1)*n+k))
 mesh=bpy.data.meshes.new('gored canopy');mesh.from_pydata(verts,[],faces);mesh.update();ob=bpy.data.objects.new('canopy',mesh);bpy.context.collection.objects.link(ob)
 for m in mats:mesh.materials.append(m)
 for j,f in enumerate(mesh.polygons):f.material_index=(j%n)//12;f.use_smooth=True
 for k in range(N):
  a=k*2*pi/N;pts=[P(.057+j*(1-.057)/30,a) for j in range(31)];curve('sewn gore',[(x,y,z+.009) for x,y,z in pts],seam,.010)
 for t in [.057,.99]:
  pts=[P(t,2*pi*k/144) for k in range(145)];curve('reinforced hem',[(x,y,z+.012) for x,y,z in pts],rim,.018)
 return lines,P
# Frame 0-2 empty (soldier exits); these seven staged assets can be timed against soldier timeline.
stages=[(.09,.32),(.26,.62),(.58,.87),(.95,.98),(1.02,.97),(.98,1.02),(.72,.48),(.25,.19)]
meta=[]
grips=json.load(open(root+'/air/soldier/grips.json'))
bodyframes=[3,4,5,6,7,8,10,11]
for faction in ['us','ge']:
 for i,(rx,ry) in enumerate(stages):
  bpy.ops.wm.read_factory_settings(use_empty=True);setup()
  line,P=canopy(faction,rx,ry,i)
  models=[ob for ob in bpy.context.scene.objects if ob.type in ['MESH','CURVE']]
  render(out+'/%s-canopy-%02d.png'%(faction,i))
  for ob in models:ob.hide_render=True
  # Cords are a separate layer. Two riser bundles converge on arm/hand grip region.
  for k in range(24):
   a=2*pi*k/24; end=P(1,a); g=grips[faction][bodyframes[i]]['grips'][0 if cos(a)>=0 else 1]; hand=(g[0],g[1],.16)
   mid=((hand[0]*.76+end[0]*.24), (hand[1]*.76+end[1]*.24),.45)
   curve('suspension cord',[hand,mid,end],line,.009 if i<3 else .008)
  for side in (-1,1):
   g=grips[faction][bodyframes[i]]['grips'][0 if side==1 else 1]; curve('woven riser',[(g[0]*.7,g[1]*.65,.12),(g[0],g[1],.16),(g[0]+side*.055,g[1]-.06,.36)],line,.021)
  render(out+'/%s-straps-%02d.png'%(faction,i))
  meta.append(dict(faction=faction,frame=i,stage=['unspool','streamer','inflate','open','descend-a','descend-b','collapse','bundle'][i],radius=[rx,ry],span=5.8,soldierFrame=bodyframes[i]))
json.dump(meta,open(out+'/stages.json','w'),indent=2)
