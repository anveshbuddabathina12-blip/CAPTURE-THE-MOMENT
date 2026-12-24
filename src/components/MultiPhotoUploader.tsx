import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { UploadCloud, X } from 'lucide-react';
import { SERVICE_CATEGORIES } from '../data/studioShowcase';
import { api, formatBytes } from '../lib/api';
import type { BookingRecord, PhotoItem } from '../types';

interface MultiPhotoUploaderProps {
  token: string;
  bookings: BookingRecord[];
  onUploaded: (photos: PhotoItem[]) => void;
}

export function MultiPhotoUploader({
  token,
  bookings,
  onUploaded,
}: MultiPhotoUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [eventTitle, setEventTitle] = useState(bookings[0]?.eventTitle || '');
  const [category, setCategory] = useState<string>(bookings[0]?.serviceCategory || 'Weddings');
  const [captureDate, setCaptureDate] = useState(
    bookings[0]?.eventDate || new Date().toISOString().slice(0, 10)
  );
  const [cameraNote, setCameraNote] = useState('');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file));
    setPreviews(urls);
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [files]);

  const appendFiles = (incoming: FileList | File[]) => {
    setFeedback(null);
    const allowed = ['image/jpeg', 'image/jpg', 'image/pjpeg', 'image/png', 'image/webp', 'image/gif'];
    const valid = Array.from(incoming).filter((file) => allowed.includes(file.type.toLowerCase()));
    if (valid.length < incoming.length) {
      setFeedback({
        kind: 'error',
        text: 'Some files were skipped. Only JPEG, PNG, WebP, and GIF images are supported.',
      });
    }
    setFiles((prev) => [...prev, ...valid].slice(0, 10));
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.length) {
      appendFiles(e.dataTransfer.files);
    }
  };

  const handleRemove = (index: number) => {
    setFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (files.length === 0) {
      setFeedback({ kind: 'error', text: 'Select at least one photo to upload.' });
      return;
    }

    setUploading(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      files.forEach((file) => formData.append('photos', file));
      formData.append('eventTitle', eventTitle.trim() || 'Personal Collection');
      formData.append('category', category);
      formData.append('captureDate', captureDate);
      formData.append('cameraNote', cameraNote.trim());

      const res = await api.uploadPhotos(token, formData);
      onUploaded(res.photos);
      setFiles([]);
      setCameraNote('');
      setFeedback({
        kind: 'success',
        text:
          res.rejected?.length > 0
            ? `Uploaded ${res.photos.length} photo(s). ${res.rejected.length} skipped due to invalid image contents.`
            : `Uploaded ${res.photos.length} photo(s) to your private gallery.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Upload failed.',
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <form
      onSubmit={handleUpload}
      className="border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F8] dark:bg-[#1C1C21] rounded-xl p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-[#0D0D0F] dark:text-[#F4F4F5]">Upload Multiple Photos</h3>
          <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
            Images are neatly organized by category, event, and date in your private gallery.
          </p>
        </div>
        <span className="font-mono text-xs text-[#71717A] dark:text-[#8B8B96] tabular-nums">
          {files.length} / 10 queued
        </span>
      </div>

      {/* Metadata fields */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="space-y-1">
          <label htmlFor="up-event" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
            Event / Album Name
          </label>
          <input
            id="up-event"
            type="text"
            list="booking-events-list"
            value={eventTitle}
            onChange={(e) => setEventTitle(e.target.value)}
            placeholder="Autumn Wedding"
            className="w-full px-3 py-2 text-sm bg-white dark:bg-[#141417] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
          />
          <datalist id="booking-events-list">
            {bookings.map((b) => (
              <option key={b.id} value={b.eventTitle} />
            ))}
          </datalist>
        </div>

        <div className="space-y-1">
          <label htmlFor="up-category" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
            Category
          </label>
          <select
            id="up-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white dark:bg-[#141417] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
          >
            {SERVICE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor="up-date" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
            Capture Date
          </label>
          <input
            id="up-date"
            type="date"
            value={captureDate}
            onChange={(e) => setCaptureDate(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white dark:bg-[#141417] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="up-note" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
            Camera / Note <span className="font-normal text-[#71717A] dark:text-[#8B8B96]">(optional)</span>
          </label>
          <input
            id="up-note"
            type="text"
            value={cameraNote}
            onChange={(e) => setCameraNote(e.target.value)}
            placeholder="35mm · Golden hour"
            className="w-full px-3 py-2 text-sm bg-white dark:bg-[#141417] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
          />
        </div>
      </div>

      {/* Drag and drop zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`border border-dashed rounded-xl p-6 text-center transition-colors ${
          dragging
            ? 'border-[#1D4ED8] bg-[#1D4ED8]/5'
            : 'border-[#D4D4D8] dark:border-[#3F3F46] bg-white dark:bg-[#141417] hover:border-[#71717A] dark:hover:border-[#52525B]'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={(e) => {
            if (e.target.files?.length) {
              appendFiles(e.target.files);
              e.target.value = '';
            }
          }}
          className="hidden"
        />
        <UploadCloud className="w-7 h-7 mx-auto text-[#52525B] dark:text-[#A1A1AA] mb-2" aria-hidden="true" />
        <p className="text-sm text-[#0D0D0F] dark:text-[#F4F4F5] font-medium">
          Drag and drop photos here, or{' '}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="text-[#1D4ED8] dark:text-[#60A5FA] underline underline-offset-2 cursor-pointer"
          >
            browse files
          </button>
        </p>
        <p className="text-xs text-[#71717A] dark:text-[#8B8B96] mt-1">
          Up to 10 images per batch · JPEG, PNG, WebP, or GIF · Max 10 MB each
        </p>
      </div>

      {/* Selected file queue previews */}
      {files.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
          {files.map((file, idx) => (
            <div
              key={`${file.name}-${idx}`}
              className="relative bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A] rounded-lg overflow-hidden"
            >
              <img
                src={previews[idx]}
                alt={file.name}
                className="w-full h-24 object-cover"
              />
              <button
                type="button"
                onClick={() => handleRemove(idx)}
                aria-label={`Remove ${file.name}`}
                className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black transition-colors"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <div className="px-2 py-1.5 text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                <p className="truncate font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">{file.name}</p>
                <p className="font-mono tabular-nums">{formatBytes(file.size)}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {feedback && (
        <p
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          className={`text-xs rounded-md px-3.5 py-2 border ${
            feedback.kind === 'error'
              ? 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900/70'
              : 'text-[#1E40AF] dark:text-[#93C5FD] bg-[#EFF6FF] dark:bg-[#172554]/50 border-[#BFDBFE] dark:border-[#1E40AF]/60'
          }`}
        >
          {feedback.text}
        </p>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={uploading || files.length === 0}
          className="px-5 py-2.5 text-sm font-medium text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white rounded-md hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
        >
          {uploading
            ? 'Uploading...'
            : files.length > 0
              ? `Upload ${files.length} Photo${files.length === 1 ? '' : 's'}`
              : 'Upload Photos'}
        </button>
      </div>
    </form>
  );
}
