'use client'

import { useState } from 'react'
import imageCompression from 'browser-image-compression'

const WEEK_OFFSET_LABELS = ['이번주', '지난주', '2주 전', '3주 전']

export default function CheckinUpload({ onDone }: { onDone: () => void }) {
  const [weekOffset, setWeekOffset] = useState(0)
  const [files, setFiles] = useState<File[]>([])
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showPast, setShowPast] = useState(false)

  function handleSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const list = Array.from(e.target.files ?? [])
    setFiles(list)
  }

  async function handleUpload() {
    if (files.length === 0) return
    setUploading(true)
    setError(null)

    try {
      const compressedFiles = await Promise.all(
        files.map((f) =>
          imageCompression(f, { maxWidthOrHeight: 1200, maxSizeMB: 0.3, useWebWorker: true })
        )
      )

      const formData = new FormData()
      compressedFiles.forEach((f) => formData.append('files', f, 'checkin.jpg'))
      formData.append('weekOffset', String(weekOffset))

      const res = await fetch('/api/checkin', { method: 'POST', body: formData })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error ?? '업로드 실패')
      }

      setFiles([])
      onDone()
    } catch (err) {
      console.error(err)
      setError('업로드에 실패했어요. 다시 시도해주세요.')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="rounded-xl border border-neutral-200 p-4 space-y-3">
      <div>
        <p className="mb-2 text-sm font-medium text-neutral-700">
          {WEEK_OFFSET_LABELS[weekOffset]} 미션 인증 사진 (3장 이상 = 성공)
        </p>
        <input
          type="file"
          accept="image/*"
          multiple
          onChange={handleSelect}
          disabled={uploading}
          className="block w-full text-sm text-neutral-600 file:mr-3 file:rounded-lg file:border-0 file:bg-neutral-900 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white disabled:opacity-50"
        />
        {files.length > 0 && (
          <p className="mt-1 text-xs text-neutral-500">
            {files.length}장 선택됨 {files.length >= 3 ? '✅ 성공 조건 충족' : `(${3 - files.length}장 더 필요해요)`}
          </p>
        )}
      </div>

      <button
        onClick={handleUpload}
        disabled={uploading || files.length === 0}
        className="w-full rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
      >
        {uploading ? '업로드 중...' : '제출하기'}
      </button>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <button
        onClick={() => setShowPast((v) => !v)}
        className="text-xs text-neutral-400 underline underline-offset-2"
      >
        {showPast ? '지난 미션 올리기 닫기' : '지난 미션 사진 올리기 (최대 3주 전까지)'}
      </button>

      {showPast && (
        <div className="flex gap-1.5 pt-1">
          {[0, 1, 2, 3].map((o) => (
            <button
              key={o}
              onClick={() => setWeekOffset(o)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                weekOffset === o ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-600'
              }`}
            >
              {WEEK_OFFSET_LABELS[o]}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
