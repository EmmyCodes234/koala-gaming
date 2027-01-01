import React, { useEffect, useRef } from 'react';
import { WebView } from 'react-native-webview';

/** Hidden WebView that executes the web canvas GIF encoder and streams the
 * base64 result back in chunks. */
export function BoardGifRunner({
  html,
  onProgress,
  onDone,
  onError,
}: {
  html: string | null;
  onProgress: (value: number) => void;
  onDone: (base64: string, meta: { width: number; height: number; frameCount: number; byteLength: number }) => void;
  onError: (message: string) => void;
}) {
  const chunksRef = useRef<string[]>([]);
  const doneRef = useRef(false);
  const progressRef = useRef(onProgress);
  const doneCbRef = useRef(onDone);
  const errorRef = useRef(onError);
  progressRef.current = onProgress;
  doneCbRef.current = onDone;
  errorRef.current = onError;

  useEffect(() => {
    chunksRef.current = [];
    doneRef.current = false;
  }, [html]);

  if (!html) return null;
  return (
    <WebView
      source={{ html }}
      originWhitelist={['*']}
      javaScriptEnabled
      domStorageEnabled={false}
      setSupportMultipleWindows={false}
      style={{ position: 'absolute', left: -9999, top: -9999, width: 1, height: 1, opacity: 0 }}
      onMessage={(event) => {
        try {
          const msg = JSON.parse(event.nativeEvent.data);
          if (msg.type === 'progress' && typeof msg.value === 'number') {
            progressRef.current(msg.value);
          } else if (msg.type === 'chunk' && typeof msg.index === 'number') {
            chunksRef.current[msg.index] = msg.data;
          } else if (msg.type === 'done') {
            if (doneRef.current) return;
            doneRef.current = true;
            doneCbRef.current(chunksRef.current.join(''), {
              width: Number(msg.width) || 720,
              height: Number(msg.height) || 900,
              frameCount: Number(msg.frameCount) || 0,
              byteLength: Number(msg.byteLength) || 0,
            });
          } else if (msg.type === 'error') {
            errorRef.current(String(msg.message || 'GIF export failed.'));
          }
        } catch {
          // ignore malformed messages
        }
      }}
      onError={() => errorRef.current('GIF export failed.')}
    />
  );
}
