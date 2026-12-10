import subprocess
import imageio_ffmpeg
from pathlib import Path
root = Path(r'E:\Kaamivo-main\Kaamivo-main\output\social')
ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
filters = "[0:v]split=2[bg][fg];[bg]scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,boxblur=35:2,eq=brightness=-0.08[back];[fg]scale=720:-2[front];[back][front]overlay=(W-w)/2:(H-h)/2,zoompan=z='1.045-0.045*on/287':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=288:s=720x1280:fps=24,fade=t=in:st=0:d=0.6,fade=t=out:st=11.3:d=0.7,format=yuv420p[v]"
subprocess.run([ffmpeg,'-y','-i',str(root/'kaamivo-instagram-launch.png'),'-filter_complex',filters,'-map','[v]','-t','12','-c:v','libx264','-preset','fast','-crf','18','-movflags','+faststart',str(root/'kaamivo-launch-reel.mp4')],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
print(root/'kaamivo-launch-reel.mp4')
