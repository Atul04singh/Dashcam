import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Camera, Square, Play, Settings, Navigation, Zap, MapPin, History, Trash2, Download, RefreshCw, Image as ImageIcon, Video, AlertTriangle, Layers, Clock } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { format } from 'date-fns';
import { Recording, Resolution, GPSData, BurstImage } from './types';
import { storage } from './services/storage';
import { cn, formatSpeed, formatDuration } from './lib/utils';

// --- COMPONENTS ---

const HUDOverlay = ({ speed, coords, duration, isRecording, isIncident }: { 
  speed: number | null, 
  coords: { lat: number, lng: number } | null,
  duration: number,
  isRecording: boolean,
  isIncident: boolean
}) => (
  <div className="absolute inset-0 pointer-events-none p-6 flex flex-col justify-between font-sans text-white/90">
    <AnimatePresence>
      {isIncident && (
        <motion.div 
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.8 }}
          className="absolute inset-x-0 top-1/2 -translate-y-1/2 flex justify-center z-[60]"
        >
          <div className="bg-red-500/20 backdrop-blur-3xl border-2 border-red-500 px-10 py-6 rounded-full flex items-center gap-4 animate-pulse shadow-[0_0_50px_rgba(239,68,68,0.5)]">
            <AlertTriangle className="text-red-500" size={32} />
            <div className="flex flex-col">
              <span className="text-2xl font-black italic tracking-tighter uppercase leading-none">Incident Detected</span>
              <span className="text-[10px] uppercase font-bold tracking-[0.3em] opacity-70">Auto-Burst Protocol Active</span>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>

    {/* Grid Overlay */}
    <div className="absolute inset-0 grid grid-cols-6 grid-rows-6 opacity-5 pointer-events-none transition-opacity duration-300" 
         style={{ borderColor: isIncident ? '#ef4444' : 'white', opacity: isIncident ? 0.2 : 0.05 }}>
      {Array.from({ length: 36 }).map((_, i) => (
        <div key={i} className="border-r border-b" style={{ borderColor: isIncident ? '#ef4444' : 'white' }}></div>
      ))}
    </div>

    {/* Top HUD */}
    <div className="flex justify-between items-start pointer-events-auto">
      <div className={cn(
        "bg-white/10 backdrop-blur-md border rounded-2xl p-4 flex gap-8 items-center transition-colors duration-300",
        isIncident ? "border-red-500/50 bg-red-500/10" : "border-white/20"
      )}>
        <div className="flex items-center gap-3">
          <div className={cn("w-3 h-3 rounded-full", (isRecording || isIncident) ? "bg-red-500 animate-pulse" : "bg-white/20")}></div>
          <div className="flex flex-col">
            <span className="text-[10px] text-white/50 uppercase tracking-tighter">Status</span>
            <span className="text-sm font-semibold tracking-wider uppercase">
              {isIncident ? 'Bursting' : isRecording ? 'Recording' : 'Standby'}
            </span>
          </div>
        </div>
        <div className="w-px h-8 bg-white/20"></div>
        <div className="flex flex-col">
          <span className="text-[10px] text-white/50 uppercase tracking-tighter">Time</span>
          <span className="text-sm font-mono">{formatDuration(duration)}</span>
        </div>
        <div className="w-px h-8 bg-white/20"></div>
        <div className="flex flex-col">
          <span className="text-[10px] text-white/50 uppercase tracking-tighter">Speed</span>
          <span className="text-sm font-bold">
            <span className="text-xl">{formatSpeed(speed)}</span>
            <span className="text-[10px] ml-1 opacity-50 uppercase">km/h</span>
          </span>
        </div>
      </div>

      <div className={cn(
        "bg-white/10 backdrop-blur-md border rounded-2xl p-4 flex gap-6 transition-colors duration-300",
        isIncident ? "border-red-500/50" : "border-white/20"
      )}>
        <div className="flex flex-col items-end">
          <span className="text-[10px] text-white/50 uppercase tracking-tighter">Coordinates</span>
          <span className="text-[11px] font-mono tracking-tight">
            {coords ? `${coords.lat.toFixed(5)}° N, ${coords.lng.toFixed(5)}° W` : 'SIGNAL ACQUIRING...'}
          </span>
        </div>
        <div className={cn(
          "w-10 h-10 rounded-full flex items-center justify-center transition-colors",
          coords ? (isIncident ? "bg-red-500/20 text-red-500" : "bg-blue-400/20 text-blue-400") : "bg-white/10 text-white"
        )}>
          {isIncident ? <AlertTriangle size={20} /> : <MapPin size={20} />}
        </div>
      </div>
    </div>

    {/* Peripheral Info */}
    <div className="flex flex-col gap-1 pointer-events-none mb-32">
      <div className="flex items-center gap-2 text-white/40">
        <div className={cn("w-2 h-2 rounded-full", coords ? "bg-green-500" : "bg-red-500")}></div>
        <span className="text-[10px] font-mono">GPS: {coords ? 'LOCKED' : 'SEARCHING'}</span>
      </div>
      <div className="flex items-center gap-2 text-white/40">
        <div className={cn("w-2 h-2 rounded-full", isIncident ? "bg-red-500 animate-bounce" : "bg-blue-400")}></div>
        <span className="text-[10px] font-mono uppercase">{isIncident ? 'IMPACT DETECTED' : 'APP: CONNECTED'}</span>
      </div>
    </div>
  </div>
);

const CameraView = ({ onSave }: { onSave: () => void }) => {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [resolution, setResolution] = useState<Resolution>('1080p');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');
  const [isRecording, setIsRecording] = useState(false);
  const [isIncident, setIsIncident] = useState(false);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState<number | null>(null);
  const [coords, setCoords] = useState<{ lat: number, lng: number } | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const gpsLogsRef = useRef<GPSData[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const locationWatchId = useRef<number | null>(null);
  const burstRef = useRef<BurstImage[]>([]);
  const lastIncidentTime = useRef<number>(0);

  const startStream = useCallback(async () => {
    try {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: resolution === '720p' ? 1280 : resolution === '1080p' ? 1920 : 3840,
          height: resolution === '720p' ? 720 : resolution === '1080p' ? 1080 : 2160,
          facingMode
        },
        audio: true
      });
      setStream(newStream);
      if (videoRef.current) videoRef.current.srcObject = newStream;
    } catch (err) {
      console.error("Camera access failed", err);
    }
  }, [resolution, facingMode, stream]);

  const captureBurstFrame = async (): Promise<BurstImage | null> => {
    if (!videoRef.current || !coords) return null;
    const canvas = document.createElement('canvas');
    canvas.width = 640; canvas.height = 360; // Incident frames at slightly lower res for storage
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.8));
    if (!blob) return null;

    return {
      id: `burst_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      blob,
      timestamp: Date.now(),
      gps: { ...coords, speed, timestamp: Date.now() }
    };
  };

  const triggerIncident = async () => {
    if (isIncident || Date.now() - lastIncidentTime.current < 20000) return; // Debounce incidents
    
    setIsIncident(true);
    lastIncidentTime.current = Date.now();
    burstRef.current = [];
    const burstDuration = 15000;
    const interval = 1000;
    let elapsed = 0;

    const burstTimer = setInterval(async () => {
      const frame = await captureBurstFrame();
      if (frame) burstRef.current.push(frame);
      elapsed += interval;
      
      if (elapsed >= burstDuration) {
        clearInterval(burstTimer);
        const images = burstRef.current;
        
        // Generate Incident Folder
        const recording: Recording = {
          id: `incident_${Date.now()}`,
          type: 'incident',
          burstImages: images,
          duration: burstDuration,
          timestamp: Date.now(),
          resolution,
          gpsLogs: images.map(img => img.gps),
          thumbnail: images.length > 0 ? await new Promise(resolve => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.readAsDataURL(images[0].blob);
          }) : ''
        };

        await storage.saveRecording(recording);
        onSave();
        setIsIncident(false);
      }
    }, interval);
  };

  useEffect(() => {
    startStream();
    
    if ("geolocation" in navigator) {
      locationWatchId.current = navigator.geolocation.watchPosition(
        (pos) => {
          setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          setSpeed(pos.coords.speed);
          
          if (isRecording) {
            gpsLogsRef.current.push({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              speed: pos.coords.speed,
              timestamp: Date.now()
            });
          }
        },
        (err) => console.error("GPS Error", err),
        { enableHighAccuracy: true }
      );
    }

    // Accelerometer Spike Detection
    const handleMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity;
      if (!acc) return;
      const totalAcc = Math.sqrt((acc.x || 0)**2 + (acc.y || 0)**2 + (acc.z || 0)**2);
      if (totalAcc > 20) { // Spike threshold ~2G for incident detection
        triggerIncident();
      }
    };

    window.addEventListener('devicemotion', handleMotion);

    return () => {
      if (locationWatchId.current !== null) navigator.geolocation.clearWatch(locationWatchId.current);
      if (stream) stream.getTracks().forEach(track => track.stop());
      window.removeEventListener('devicemotion', handleMotion);
    };
  }, [resolution, isRecording, facingMode]);

  const captureImage = async () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    ctx.drawImage(videoRef.current, 0, 0);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    if (!blob) return;

    // Generate thumbnail
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = 320; thumbCanvas.height = 180;
    const thumbCtx = thumbCanvas.getContext('2d');
    if (thumbCtx) thumbCtx.drawImage(videoRef.current, 0, 0, 320, 180);

    const recording: Recording = {
      id: `img_${Date.now()}`,
      type: 'image',
      blob: blob,
      duration: 0,
      timestamp: Date.now(),
      resolution,
      gpsLogs: coords ? [{ ...coords, speed, timestamp: Date.now() }] : [],
      thumbnail: thumbCanvas.toDataURL('image/jpeg', 0.5)
    };

    await storage.saveRecording(recording);
    onSave();
    
    // Quick flash effect
    const flash = document.createElement('div');
    flash.className = 'fixed inset-0 bg-white z-[100] animate-out fade-out duration-300';
    document.body.appendChild(flash);
    setTimeout(() => flash.remove(), 300);
  };

  const toggleRecording = async () => {
    if (!isRecording) {
      if (!stream) return;
      const options = { mimeType: 'video/webm;codecs=vp9,opus' };
      if (!MediaRecorder.isTypeSupported(options.mimeType)) options.mimeType = 'video/webm';
      
      const recorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];
      gpsLogsRef.current = [];
      
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        const fullBlob = new Blob(chunksRef.current, { type: 'video/webm' });
        const canvas = document.createElement('canvas');
        canvas.width = 320; canvas.height = 180;
        const ctx = canvas.getContext('2d');
        if (ctx && videoRef.current) ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
        
        const recording: Recording = {
          id: `rec_${Date.now()}`,
          type: 'video',
          blob: fullBlob,
          duration: duration,
          timestamp: Date.now(),
          resolution,
          gpsLogs: gpsLogsRef.current,
          thumbnail: canvas.toDataURL('image/jpeg', 0.5)
        };
        
        await storage.saveRecording(recording);
        onSave();
        setDuration(0);
      };

      recorder.start();
      setIsRecording(true);
      timerRef.current = setInterval(() => setDuration(prev => prev + 1000), 1000);
    } else {
      if (mediaRecorderRef.current) mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) clearInterval(timerRef.current);
    }
  };

  return (
    <div className="relative h-full bg-[#0c0d10] overflow-hidden select-none">
      <div className="absolute inset-0 bg-gradient-to-br from-[#1a1c24] via-[#0c0d10] to-[#12141a]">
        <video 
          ref={videoRef} 
          autoPlay 
          muted 
          playsInline 
          className="w-full h-full object-cover opacity-80"
        />
      </div>
      
      <HUDOverlay 
        speed={speed} 
        coords={coords} 
        duration={duration} 
        isRecording={isRecording} 
        isIncident={isIncident}
      />

      {/* Right Sidebar Controls */}
      <div className="absolute right-6 top-1/2 -translate-y-1/2 flex flex-col gap-4">
        <button 
          onClick={toggleRecording}
          className={cn(
            "w-20 h-20 bg-white/10 backdrop-blur-xl border-2 rounded-3xl flex flex-col items-center justify-center transition-all group",
            isRecording ? "border-red-500/50 hover:bg-red-500/10" : "border-white/30 hover:bg-white/20"
          )}
        >
          <div className={cn(
            "rounded-full mb-1 transition-all",
            isRecording ? "w-6 h-6 bg-red-600 rounded-sm" : "w-8 h-8 bg-red-600"
          )}></div>
          <span className="text-[9px] uppercase tracking-widest font-bold">
            {isRecording ? 'Stop' : 'Rec'}
          </span>
        </button>

        <div className="w-20 bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-3 flex flex-col gap-5">
           <button 
            disabled={isRecording}
            onClick={captureImage}
            className="flex flex-col items-center gap-1 hover:opacity-100 transition-opacity disabled:opacity-20"
          >
            <Camera size={20} />
            <span className="text-[9px] uppercase">Photo</span>
          </button>

          <button 
            disabled={isRecording}
            onClick={() => setFacingMode(prev => prev === 'user' ? 'environment' : 'user')}
            className="flex flex-col items-center gap-1 hover:opacity-100 transition-opacity disabled:opacity-20"
          >
            <RefreshCw size={20} className={cn("transition-transform", facingMode === 'user' ? "rotate-180" : "rotate-0")} />
            <span className="text-[9px] uppercase">Flip</span>
          </button>

          <button 
            onClick={() => setShowSettings(!showSettings)}
            className="flex flex-col items-center gap-1 hover:opacity-100 transition-opacity"
          >
            <Settings size={20} className={cn("transition-transform", showSettings && "rotate-90")} />
            <span className="text-[9px] uppercase">Setup</span>
          </button>
          
          <div className="flex flex-col items-center gap-1 opacity-100 border-t border-white/10 pt-2">
            <Video size={16} />
            <span className="text-[10px] font-bold text-blue-400 uppercase leading-none">{resolution}</span>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {showSettings && (
          <motion.div 
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="absolute right-32 top-1/2 -translate-y-1/2 bg-white/10 backdrop-blur-2xl border border-white/20 p-4 rounded-3xl flex flex-col gap-3 min-w-[140px] shadow-2xl"
          >
            {(['720p', '1080p', '4k'] as Resolution[]).map(res => (
              <button
                key={res}
                disabled={isRecording}
                onClick={() => {
                  setResolution(res);
                  setShowSettings(false);
                }}
                className={cn(
                  "px-4 py-3 rounded-2xl text-[10px] uppercase font-bold tracking-widest transition-all flex justify-between items-center",
                  resolution === res ? "bg-white/20 text-white" : "text-white/40 hover:text-white/70 bg-white/5",
                  isRecording && "opacity-30"
                )}
              >
                {res}
                {resolution === res && <div className="w-1.5 h-1.5 rounded-full bg-blue-400 shadow-[0_0_8px_rgba(96,165,250,0.6)]" />}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const RecordingsView = () => {
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [selected, setSelected] = useState<Recording | null>(null);
  const [activeTab, setActiveTab] = useState<'video' | 'data'>('video');
  const [mediaFilter, setMediaFilter] = useState<'video' | 'image' | 'incident'>('incident');
  const [selectedBurstFrame, setSelectedBurstFrame] = useState<number>(0);
  const [isSeeding, setIsSeeding] = useState(false);

  const load = async () => {
    const items = await storage.getAllRecordings();
    setRecordings(items);
  };

  useEffect(() => { load(); }, []);

  const seedDemoData = async () => {
    setIsSeeding(true);
    try {
      const demoImages = [
        'https://images.unsplash.com/photo-1594911776510-47b2c59a03f4?q=80&w=800&auto=format&fit=crop',
        'https://images.unsplash.com/photo-1544027993-37dbfe43562a?q=80&w=800&auto=format&fit=crop',
        'https://images.unsplash.com/photo-1517531747107-1738c82b0473?q=80&w=800&auto=format&fit=crop'
      ];

      const burstImages: BurstImage[] = [];
      for (let i = 0; i < 15; i++) {
        const url = demoImages[i % demoImages.length];
        const res = await fetch(url);
        const blob = await res.blob();
        burstImages.push({
          id: `demo_${Date.now()}_${i}`,
          blob,
          timestamp: Date.now() - (15 - i) * 1000,
          gps: {
            latitude: 40.7128 + (Math.random() - 0.5) * 0.001,
            longitude: -74.0060 + (Math.random() - 0.5) * 0.001,
            speed: 12 + Math.random() * 5,
            timestamp: Date.now() - (15 - i) * 1000
          }
        });
      }

      const demoIncident: Recording = {
        id: `demo_incident_${Date.now()}`,
        type: 'incident',
        burstImages,
        duration: 15000,
        timestamp: Date.now(),
        resolution: '1080p',
        gpsLogs: burstImages.map(img => img.gps),
        thumbnail: await new Promise(resolve => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(burstImages[0].blob);
        })
      };

      await storage.saveRecording(demoIncident);
      await load();
    } catch (err) {
      console.error("Seeding failed", err);
    } finally {
      setIsSeeding(false);
    }
  };

  const deleteRec = async (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    await storage.deleteRecording(id);
    load();
    if (selected?.id === id) setSelected(null);
  };

  const downloadRec = (rec: Recording, e: React.MouseEvent) => {
    e.stopPropagation();
    if (rec.type === 'incident') {
      rec.burstImages?.forEach((img, i) => {
        const url = URL.createObjectURL(img.blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `incident_${format(rec.timestamp, 'yyyyMMdd_HHmm')}_frame_${i}.jpg`;
        a.click();
        URL.revokeObjectURL(url);
      });
      return;
    }
    const url = URL.createObjectURL(rec.blob!);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexus_${format(rec.timestamp, 'yyyyMMdd_HHmm')}.${rec.type === 'video' ? 'webm' : 'jpg'}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredRecordings = recordings.filter(r => r.type === mediaFilter);

  return (
    <div className="h-full bg-[#0c0d10] text-white flex flex-col">
      <header className="p-8 flex justify-between items-end">
        <div>
          <h1 className="text-3xl font-bold tracking-tighter uppercase italic opacity-20 absolute -top-2 left-8 pointer-events-none select-none">Library</h1>
          <div className="flex gap-4 items-center">
            <button 
              onClick={() => setMediaFilter('video')}
              className={cn("text-xl font-bold tracking-tight transition-opacity", mediaFilter === 'video' ? "opacity-100" : "opacity-30")}
            >
              VIDEOS
            </button>
            <div className="w-px h-6 bg-white/20" />
            <button 
              onClick={() => setMediaFilter('image')}
              className={cn("text-xl font-bold tracking-tight transition-opacity", mediaFilter === 'image' ? "opacity-100" : "opacity-30")}
            >
              PHOTOS
            </button>
            <div className="w-px h-6 bg-white/20" />
            <button 
              onClick={() => setMediaFilter('incident')}
              className={cn("text-xl font-bold tracking-tight transition-opacity flex items-center gap-2", mediaFilter === 'incident' ? "opacity-100 text-red-500" : "opacity-30")}
            >
              <AlertTriangle size={18} />
              INCIDENTS
            </button>
          </div>
          <p className="text-[10px] text-white/40 uppercase tracking-widest">{filteredRecordings.length} {mediaFilter} objects detected</p>
        </div>
        <button onClick={load} className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center hover:bg-white/20 transition-all">
          <History size={20} />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-8 pb-8">
        {filteredRecordings.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-white/10 gap-6">
            <div className="w-24 h-24 rounded-3xl border-2 border-dashed border-white/10 flex items-center justify-center">
              {mediaFilter === 'video' ? <Video size={40} /> : mediaFilter === 'incident' ? <AlertTriangle size={40} /> : <ImageIcon size={40} />}
            </div>
            <div className="flex flex-col items-center gap-2">
              <p className="text-xs uppercase tracking-[0.2em]">No {mediaFilter} items found</p>
              {mediaFilter === 'incident' && (
                <button 
                  onClick={seedDemoData}
                  disabled={isSeeding}
                  className="mt-4 px-6 py-3 bg-white/5 border border-white/20 rounded-2xl text-[10px] uppercase font-bold tracking-widest hover:bg-white/10 transition-all text-white/60 active:scale-95 disabled:opacity-50"
                >
                  {isSeeding ? 'Initializing Protocol...' : 'Load Demo Pothole Incident'}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredRecordings.map(rec => (
              <motion.div 
                key={rec.id}
                onClick={() => {
                  setSelected(rec);
                  setSelectedBurstFrame(0);
                }}
                className={cn(
                  "group bg-white/5 backdrop-blur-md border rounded-3xl overflow-hidden cursor-pointer hover:bg-white/10 transition-all shadow-2xl",
                  rec.type === 'incident' ? "border-red-500/20" : "border-white/10"
                )}
              >
                <div className="aspect-video relative">
                  <img src={rec.thumbnail} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-1000" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-60" />
                  {rec.type === 'incident' && (
                    <div className="absolute inset-0 bg-red-500/10 pointer-events-none" />
                  )}
                  <div className="absolute top-3 left-3 px-2 py-1 rounded-lg bg-black/40 backdrop-blur-md border border-white/10 text-[9px] font-mono tracking-widest text-white/80">
                    {format(rec.timestamp, 'MMM dd | HH:mm')}
                  </div>
                  <div className="absolute top-3 right-3 px-2 py-1 rounded-lg bg-black/40 backdrop-blur-md border border-white/10 text-[9px] font-mono tracking-widest text-blue-400">
                    {rec.type === 'incident' ? `${rec.burstImages?.length} BURST` : rec.resolution}
                  </div>
                </div>
                <div className="p-5 flex justify-between items-center">
                  <div>
                    <h3 className="text-xs font-bold tracking-tight uppercase">
                      {rec.type === 'incident' ? 'Impact Protocol Cluster' : format(rec.timestamp, 'EEEE')}
                    </h3>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[9px] text-white/30 uppercase tracking-widest">
                        {rec.type === 'video' ? formatDuration(rec.duration) : rec.type === 'incident' ? 'AUTO-GEN FOLDER' : 'SINGLE CAPTURE'}
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={(e) => downloadRec(rec, e)} className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center hover:bg-white/20 transition-all">
                      <Download size={14} />
                    </button>
                    <button onClick={(e) => deleteRec(rec.id, e)} className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center hover:bg-red-500/20 hover:text-red-500 transition-all">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>

      <AnimatePresence>
        {selected ? (
          <div className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-3xl flex flex-col items-center justify-center p-6">
            <div className={cn(
              "w-full max-w-7xl bg-white/5 border rounded-[40px] overflow-hidden flex flex-col h-full max-h-[95vh] shadow-3xl",
              selected.type === 'incident' ? "border-red-500/30" : "border-white/10"
            )}>
              <div className="p-6 flex justify-between items-center border-b border-white/5 bg-white/5">
                <div className="flex gap-6 items-center">
                  <div className="flex gap-6">
                    <button 
                      onClick={() => setActiveTab('video')}
                      className={cn("text-[10px] uppercase tracking-[0.2em] font-bold pb-2 transition-all border-b-2", activeTab === 'video' ? "border-blue-400 text-white" : "border-transparent text-white/30")}
                    >
                      {selected.type === 'video' ? 'Visual Feed' : selected.type === 'incident' ? 'TIMELINE FEED' : 'Photo Viewer'}
                    </button>
                    {(selected.type === 'video' || selected.type === 'incident') && (
                      <button 
                        onClick={() => setActiveTab('data')}
                        className={cn("text-[10px] uppercase tracking-[0.2em] font-bold pb-2 transition-all border-b-2", activeTab === 'data' ? "border-blue-400 text-white" : "border-transparent text-white/30")}
                      >
                        Telemetry Logs
                      </button>
                    )}
                  </div>
                  {selected.type === 'incident' && (
                    <div className="px-3 py-1 bg-red-500 text-[9px] font-black uppercase italic rounded-lg tracking-widest animate-pulse">
                      Incident Data
                    </div>
                  )}
                </div>
                <button onClick={() => setSelected(null)} className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 transition-all">
                  <Square size={16} />
                </button>
              </div>

              <div className="flex-1 overflow-hidden flex flex-col">
                {activeTab === 'video' ? (
                  <div className="flex-1 flex flex-col overflow-hidden">
                    {selected.type === 'incident' ? (
                      <div className="flex-1 flex overflow-hidden p-8 gap-8">
                         {/* Large Viewer */}
                         <div className="flex-[3] relative border-[12px] border-white/5 rounded-3xl overflow-hidden shadow-inner bg-black flex items-center justify-center">
                            <img 
                              src={URL.createObjectURL(selected.burstImages![selectedBurstFrame].blob)} 
                              className="w-full h-full object-contain"
                            />
                            <div className="absolute bottom-6 left-6 right-6 flex justify-between items-end pointer-events-none">
                               <div className="bg-black/60 backdrop-blur-xl border border-white/10 p-4 rounded-2xl flex flex-col gap-1">
                                  <span className="text-[10px] text-white/40 uppercase tracking-widest font-bold">Frame Coordinates</span>
                                  <span className="text-xs font-mono font-bold text-blue-400">
                                    {selected.burstImages![selectedBurstFrame].gps.latitude.toFixed(6)}° N, {selected.burstImages![selectedBurstFrame].gps.longitude.toFixed(6)}° W
                                  </span>
                               </div>
                               <div className="bg-black/60 backdrop-blur-xl border border-white/10 p-4 rounded-2xl flex items-center gap-4">
                                  <div className="flex flex-col">
                                     <span className="text-[10px] text-white/40 uppercase tracking-widest font-bold">Impact Speed</span>
                                     <span className="text-xl font-bold">{formatSpeed(selected.burstImages![selectedBurstFrame].gps.speed)} KM/H</span>
                                  </div>
                               </div>
                            </div>
                         </div>
                         {/* Vertical Strip */}
                         <div className="flex-[1] flex flex-col gap-4 overflow-y-auto pr-2 custom-scrollbar">
                            <h4 className="text-[10px] text-white/30 uppercase tracking-[0.3em] font-bold sticky top-0 bg-[#0c0d10] py-2 z-10">Sequence Timeline</h4>
                            {selected.burstImages?.map((img, i) => (
                              <button 
                                key={img.id}
                                onClick={() => setSelectedBurstFrame(i)}
                                className={cn(
                                  "relative aspect-video rounded-2xl overflow-hidden border-2 transition-all shrink-0",
                                  selectedBurstFrame === i ? "border-red-500 scale-[1.02] shadow-[0_0_20px_rgba(239,68,68,0.3)]" : "border-white/5 opacity-50 hover:opacity-80"
                                )}
                              >
                                <img src={URL.createObjectURL(img.blob)} className="w-full h-full object-cover" />
                                <div className="absolute inset-0 bg-black/20" />
                                <div className="absolute top-2 left-2 w-6 h-6 rounded-lg bg-black/60 flex items-center justify-center text-[10px] font-bold">
                                  #{i + 1}
                                </div>
                              </button>
                            ))}
                         </div>
                      </div>
                    ) : (
                      <div className="w-full h-full p-8 flex items-center justify-center">
                        <div className="w-full h-full relative border-[12px] border-white/5 rounded-3xl overflow-hidden shadow-inner">
                          {selected.type === 'video' ? (
                            <video 
                              src={URL.createObjectURL(selected.blob!)} 
                              controls 
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <img 
                              src={URL.createObjectURL(selected.blob!)} 
                              className="w-full h-full object-contain"
                            />
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="h-full overflow-y-auto p-12 space-y-8 font-sans">
                     <div className="grid grid-cols-3 gap-6">
                        {[{ label: 'Top Speed', value: Math.max(...selected.gpsLogs.map(l => l.speed || 0)) * 3.6, unit: 'km/h' },
                          { label: 'Avg Speed', value: (selected.gpsLogs.reduce((acc, l) => acc + (l.speed || 0), 0) / selected.gpsLogs.length || 0) * 3.6, unit: 'km/h' },
                          { label: 'Data Density', value: selected.gpsLogs.length, unit: 'LOGS' }
                        ].map((stat, i) => (
                          <div key={i} className="bg-white/5 backdrop-blur-md border border-white/10 p-6 rounded-3xl">
                            <div className="text-[10px] uppercase tracking-[0.2em] text-white/40 mb-2">{stat.label}</div>
                            <div className="text-3xl font-bold flex items-baseline gap-2">
                               {stat.value.toFixed(1)}
                               <span className="text-xs opacity-30 font-normal uppercase">{stat.unit}</span>
                            </div>
                          </div>
                        ))}
                     </div>
                     
                     <div className="space-y-2">
                       <div className="flex text-[10px] text-white/20 uppercase tracking-widest px-4 font-bold border-b border-white/5 pb-2">
                          <div className="flex-[1]">Sequence</div>
                          <div className="flex-[2]">Time Offset</div>
                          <div className="flex-[3]">Coordinates</div>
                          <div className="flex-[1] text-right">Instant Speed</div>
                       </div>
                       {selected.gpsLogs.map((log, i) => (
                         <div key={i} className={cn(
                           "flex text-[11px] px-4 py-4 rounded-2xl transition-colors border",
                           selected.type === 'incident' && i === selectedBurstFrame ? "bg-red-500/20 border-red-500/50" : "bg-white/5 border-white/5 hover:bg-white/10"
                         )}>
                           <div className="flex-[1] opacity-20 font-mono">FRAME #{i + 1}</div>
                           <div className="flex-[2] opacity-50 font-mono">{selected.type === 'incident' ? `+${i}s MARK` : format(log.timestamp, 'HH:mm:ss.SS')}</div>
                           <div className="flex-[3] text-white/60 font-mono tracking-tight">{log.latitude.toFixed(6)}°, {log.longitude.toFixed(6)}°</div>
                           <div className="flex-[1] text-right font-bold text-blue-400 font-mono italic">{formatSpeed(log.speed)} KM/H</div>
                         </div>
                       ))}
                     </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </AnimatePresence>
    </div>
  );
};

export default function App() {
  const [view, setView] = useState<'camera' | 'recordings'>('camera');
  const [newSaveTick, setNewSaveTick] = useState(0);

  return (
    <div className="fixed inset-0 bg-[#0c0d10] text-white font-sans overflow-hidden">
      <div className="h-full flex flex-col relative">
        <main className="flex-1 overflow-hidden relative">
          {view === 'camera' ? (
            <CameraView onSave={() => setNewSaveTick(t => t + 1)} />
          ) : (
            <RecordingsView key={newSaveTick} />
          )}
        </main>

        {/* Bottom Nav Bar */}
        <div className="absolute bottom-6 left-6 right-6 h-24 flex gap-4 pointer-events-none">
          <button 
            onClick={() => setView('recordings')}
            className={cn(
              "w-24 h-full bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl flex flex-col items-center justify-center hover:bg-white/20 transition-all pointer-events-auto",
              view === 'recordings' && "bg-white/20 border-white/40 ring-1 ring-white/10"
            )}
          >
            <div className="relative">
              <History size={24} className={view === 'recordings' ? "text-blue-400" : "text-white"} />
              {newSaveTick > 0 && view === 'camera' && (
                <div className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-blue-500 rounded-full ring-4 ring-blue-500/20" />
              )}
            </div>
            <span className="text-[9px] font-bold uppercase tracking-widest mt-2">Library</span>
          </button>

          <div className="flex-1 bg-white/5 backdrop-blur-xl border border-white/10 rounded-[32px] flex items-center px-8 gap-10 pointer-events-auto">
            <button 
              onClick={() => setView('camera')}
              className={cn(
                "flex flex-col items-center gap-1 transition-all group",
                view === 'camera' ? "opacity-100 scale-110" : "opacity-40 hover:opacity-60"
              )}
            >
              <div className={cn("w-10 h-10 rounded-full flex items-center justify-center transition-all", view === 'camera' ? "bg-red-500 shadow-[0_0_20px_rgba(239,68,68,0.4)]" : "bg-white/10")}>
                <Camera size={20} />
              </div>
              <span className="text-[9px] uppercase font-bold tracking-tighter">Live Feed</span>
            </button>

            <div className="flex-1 flex flex-col justify-center text-right border-l border-white/10 pl-10 opacity-60">
              <span className="text-[9px] text-white/50 uppercase tracking-widest">Storage Status</span>
              <span className="text-xs font-bold font-mono">ENCRYPTED CACHE <span className="text-blue-400">ACTIVE</span></span>
              <div className="w-full bg-white/10 h-1 mt-2 rounded-full overflow-hidden">
                <div className="bg-blue-500 h-full w-[25%]" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
