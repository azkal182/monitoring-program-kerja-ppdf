"use client";

import { useRef, useState, useCallback, useEffect } from "react";
import { Camera, RefreshCw, Check, ImagePlus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface PhotoCaptureProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCapture: (imageData: string, caption: string) => Promise<void>;
}

export function PhotoCaptureDialog({
  open,
  onOpenChange,
  onCapture,
}: PhotoCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [hasStream, setHasStream] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [cameraError, setCameraError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setHasStream(false);
  }, []);

  const startCamera = useCallback(async () => {
    try {
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("Browser tidak mendukung kamera langsung. Gunakan Pilih File.");
        return;
      }
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = mediaStream;
      setHasStream(true);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
    } catch {
      setCameraError("Kamera web tidak dapat diakses. Gunakan Pilih File.");
    }
  }, []);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      stopCamera();
      setCapturedImage(null);
      setCaption("");
      setCameraError(null);
    } else {
      void startCamera();
    }
    onOpenChange(newOpen);
  };

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(video, 0, 0);
      const imageData = canvas.toDataURL("image/jpeg", 0.85);
      setCapturedImage(imageData);
      stopCamera();
    }
  };

  const retakePhoto = () => {
    setCapturedImage(null);
    void startCamera();
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("File harus berupa gambar");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      setCapturedImage(result);
      stopCamera();
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async () => {
    if (!capturedImage) return;
    const snapshot = capturedImage;
    const note = caption;
    handleOpenChange(false);

    try {
      await onCapture(snapshot, note);
    } catch {
      // Handled via UploadProgress
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Kamera Web</DialogTitle>
          <DialogDescription>
            Ambil foto langsung dari kamera perangkat atau pilih file
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-black">
            {!capturedImage ? (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />
                {cameraError && (
                  <div className="absolute inset-0 flex items-center justify-center bg-muted p-4 text-center text-sm text-muted-foreground">
                    {cameraError}
                  </div>
                )}
              </>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={capturedImage}
                alt="Hasil tangkapan"
                className="h-full w-full object-cover"
              />
            )}
          </div>

          <canvas ref={canvasRef} className="hidden" />

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleFileSelect}
          />

          {capturedImage && (
            <Input
              placeholder="Tambah keterangan foto (opsional)"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
            />
          )}
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-row">
          {!capturedImage ? (
            <>
              <Button
                variant="outline"
                className="w-full sm:w-auto"
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus className="mr-2 h-4 w-4" />
                Pilih File
              </Button>
              <Button
                className="w-full sm:w-auto"
                onClick={capturePhoto}
                disabled={!hasStream}
              >
                <Camera className="mr-2 h-4 w-4" />
                Ambil Foto
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                className="w-full sm:w-auto"
                onClick={retakePhoto}
              >
                <RefreshCw className="mr-2 h-4 w-4" />
                Ambil Ulang
              </Button>
              <Button className="w-full sm:w-auto" onClick={handleSubmit}>
                <Check className="mr-2 h-4 w-4" />
                Upload Foto
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
