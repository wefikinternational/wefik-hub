'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera as CameraIcon, RotateCcw } from 'lucide-react';
import { Btn } from '@/components/ui/primitives';

const SIZE = 720;

/** The front camera, live. There is no way to choose an old picture: that is the point of it. */
export default function Camera({ photo, onPhoto }: { photo: Blob | null; onPhoto: (b: Blob | null) => void }) {
	const video = useRef<HTMLVideoElement>(null);
	const stream = useRef<MediaStream | null>(null);
	const [state, setState] = useState<'starting' | 'live' | 'refused' | 'none' | 'busy'>('starting');
	const [url, setUrl] = useState('');

	const stop = useCallback(() => { stream.current?.getTracks().forEach(t => t.stop()); stream.current = null; }, []);
	const begin = useCallback(async () => {
		setState('starting');
		// Some apps open links in their own small browser, which has no camera.
		if (!navigator.mediaDevices?.getUserMedia) return setState('none');
		try {
			stop();
			const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } } });
			if (!video.current) return s.getTracks().forEach(t => t.stop());
			stream.current = s;
			video.current.srcObject = s;
			await video.current.play().catch(() => {});
			setState('live');
		} catch (e: any) { setState(e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'refused' : e?.name === 'NotReadableError' ? 'busy' : 'none'); }
	}, [stop]);

	useEffect(() => { if (!photo) void begin(); return stop; }, [photo, begin, stop]);
	useEffect(() => { if (!photo) return; const u = URL.createObjectURL(photo); setUrl(u); return () => URL.revokeObjectURL(u); }, [photo]);

	const take = () => {
		const v = video.current;
		if (!v?.videoWidth) return;
		const side = Math.min(v.videoWidth, v.videoHeight), out = Math.min(SIZE, side), c = document.createElement('canvas');
		c.width = c.height = out;
		c.getContext('2d')!.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, out, out);
		c.toBlob(b => { if (b) { stop(); onPhoto(b); } }, 'image/jpeg', 0.78);
	};

	const help = state === 'refused' ? ['The camera is not allowed', 'Tap the lock or the “AA” next to the address, allow the camera, then try again.']
		: state === 'none' ? ['No camera here', 'Open this page in Chrome or Safari on your phone, not inside another app.']
		: state === 'busy' ? ['The camera is in use', 'Close other apps that use it, then try again.'] : null;
	return (
		<div>
			<div className="relative mx-auto aspect-square w-full max-w-[320px] overflow-hidden rounded-[28px] bg-[#151413]">
				{photo && url ? <img src={url} alt="The photo you took" className="h-full w-full object-cover" /> : <video ref={video} playsInline muted autoPlay aria-label="Camera" className="h-full w-full -scale-x-100 object-cover" />}
				{help && !photo && (
					<div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#151413] px-6 text-center text-white" role="alert">
						<p className="text-[17px] font-semibold">{help[0]}</p><p className="text-[14px] text-white/75">{help[1]}</p>
						<Btn variant="secondary" className="mt-3" onClick={begin}>Try again</Btn>
					</div>
				)}
				{!photo && !help && (
					<button type="button" onClick={take} disabled={state !== 'live'} aria-label="Take the photo" className="absolute bottom-4 left-1/2 grid h-[68px] w-[68px] -translate-x-1/2 place-items-center rounded-full border-4 border-white/90 bg-white/25 text-white backdrop-blur transition-transform active:scale-95 disabled:opacity-40"><CameraIcon className="h-7 w-7" /></button>
				)}
			</div>
			{photo && <div className="mt-3 text-center"><Btn variant="ghost" onClick={() => onPhoto(null)}><RotateCcw className="h-4 w-4" />Take it again</Btn></div>}
		</div>
	);
}
