import bpy, math, os, json
from mathutils import Vector, Matrix
from math import pi, sin, cos
root=os.path.abspath(os.environ.get('BRAID_AIR_BAKE','air-bake'))
out=root+'/air'
os.makedirs(out+'/soldier',exist_ok=True)
models=os.path.abspath(os.environ.get('BRAID_AIR_MODELS','Assets/soldiers'))
def setup(res,span):
    s=bpy.context.scene
    s.render.engine='CYCLES'; s.cycles.samples=48; s.cycles.use_denoising=False
    s.render.resolution_x=res; s.render.resolution_y=res; s.render.resolution_percentage=100
    s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'; s.render.film_transparent=True
    s.world=bpy.data.worlds.new('soft sky'); s.world.use_nodes=True
    s.world.node_tree.nodes.get('Background').inputs[0].default_value=(.72,.79,.9,1);s.world.node_tree.nodes.get('Background').inputs[1].default_value=.45
    s.view_settings.view_transform='Standard'
    bpy.ops.object.camera_add(location=(0,0,10),rotation=(0,0,pi))
    s.camera=bpy.context.object;s.camera.data.type='ORTHO';s.camera.data.ortho_scale=span
    for loc,power,size in [((-3,-4,6),630,5),((3,2,4),240,5)]:
      bpy.ops.object.light_add(type='AREA',location=loc)
      ob=bpy.context.object; ob.data.energy=power;ob.data.shape='DISK';ob.data.size=size;ob.rotation_euler=(-ob.location).to_track_quat('-Z','Y').to_euler()
def render(path):
    bpy.context.scene.render.filepath=path
    bpy.ops.render.render(write_still=True)
def aim(arm,name,target):
    b=arm.pose.bones.get('mixamorig:'+name)
    if not b:return
    bpy.context.view_layer.update()
    h=b.head.copy(); d=(b.tail-b.head).normalized(); t=Vector(target).normalized()
    q=d.rotation_difference(t); b.matrix=Matrix.Translation(h)@q.to_matrix().to_4x4()@Matrix.Translation(-h)@b.matrix
    bpy.context.view_layer.update()
# 12 authored samples: jump, unspool / arm raise, descent sway, touchdown flex, release
poses=[('jump',0,.07),('jump',.12,.15),('jump',.23,.28),('deploy',.4,.50),('deploy',.58,.73),('deploy',.83,.91),('deploy',1,1),('descent',1,.97),('descent',1,1.04),('descent',1,.99),('land',.55,.65),('land',.12,.18)]
meta={}
for faction in ['us','ge']:
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.fbx(filepath=models+'/'+faction+'-paratrooper.fbx')
 arm=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
 arm.animation_data_clear()
 setup(192,1.22)
 meta[faction]=[]
 for i,(phase,raise_amt,leg) in enumerate(poses):
  arm.rotation_euler=(0,0,0); arm.location=(0,0,0)
  for b in arm.pose.bones:b.matrix_basis=Matrix.Identity(4)
  bpy.context.view_layer.update()
  # Arms: tucked on exit, rise through deployment; elbows flex and hands converge on risers
  for side,sgn in [('Left',1),('Right',-1)]:
   sway=(sin(i*1.6)*.07 if phase=='descent' else 0)*sgn
   aim(arm,side+'Arm',(sgn*(.68-.12*raise_amt),-.26-.05*raise_amt,-.65+1.45*raise_amt))
   aim(arm,side+'ForeArm',(sgn*(-.27+.28*(1-raise_amt)), -.7+.23*raise_amt,.68+.24*raise_amt))
   aim(arm,side+'Hand',(sgn*-.06,-.19,.97))
   aim(arm,side+'UpLeg',(sgn*.12+sway,-.15-.3*(1-leg),-.95))
   aim(arm,side+'Leg',(sgn*.04,.40+.35*(1-leg),-.9))
   aim(arm,side+'Foot',(sgn*.04,-.78,-.62))
  # Pose the complete body around its hips so the freefall/landing silhouette reads from overhead.
  arm.rotation_euler.x=math.radians([54,42,28,18,11,6,4,7,4,1,23,38][i]); arm.rotation_euler.y=math.radians([0,4,-5,2,0,0,0,-4,2,4,0,0][i])
  bpy.context.view_layer.update(); hp=arm.matrix_world@arm.pose.bones.get('mixamorig:Hips').head
  arm.location.x-=hp.x; arm.location.y-=hp.y; bpy.context.view_layer.update()
  hands=[]
  for side in ['Left','Right']:
   b=arm.pose.bones.get('mixamorig:'+side+'Hand')
   p=arm.matrix_world@((b.head+b.tail)*.5)
   hands.append([round(float(p.x),4),round(float(p.y),4),round(float(p.z),4)])
  path=out+'/soldier/'+faction+'-%02d.png'%i
  render(path)
  meta[faction].append({'frame':i,'phase':phase,'grips':hands})
json.dump(meta,open(out+'/soldier/grips.json','w'),indent=2)
