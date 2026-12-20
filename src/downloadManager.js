import * as FileSystem from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import * as Notifications from 'expo-notifications';

// NOTE on "Android DownloadManager": Expo (managed workflow, no custom native code)
// does not expose android.app.DownloadManager directly — that requires a native
// module / config plugin. This manager uses expo-file-system's resumable download
// (which gives the same user-visible result: progress, pause/resume, file size,
// and a completion notification) and then hands the finished file to
// expo-media-library so it lands in the device's public Movies/Download area,
// same as a DownloadManager-driven download would. If you eject to a bare RN
// project, this is the place to swap in a real DownloadManager native bridge.

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function ensurePermissions() {
  const { status } = await MediaLibrary.requestPermissionsAsync();
  return status === 'granted';
}

function filenameFromUrl(url) {
  try {
    const clean = url.split('?')[0];
    const parts = clean.split('/');
    const name = parts[parts.length - 1] || `video_${Date.now()}.mp4`;
    return name.includes('.') ? name : `${name}.mp4`;
  } catch (e) {
    return `video_${Date.now()}.mp4`;
  }
}

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let n = bytes;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(1)} ${units[i]}`;
}

/**
 * Starts a download with progress callbacks.
 * @param {string} url source video URL (already filtered to be a direct, non-DRM file)
 * @param {(info: {progress:number, bytesWritten:number, totalBytes:number}) => void} onProgress
 * @returns {{ id: string, promise: Promise<{uri:string, filename:string}>, cancel: () => void }}
 */
export function startVideoDownload(url, onProgress) {
  const filename = filenameFromUrl(url);
  const fileUri = FileSystem.documentDirectory + filename;
  const id = `${Date.now()}_${Math.round(Math.random() * 1e6)}`;

  const resumable = FileSystem.createDownloadResumable(
    url,
    fileUri,
    {},
    (downloadProgress) => {
      const { totalBytesWritten, totalBytesExpectedToWrite } = downloadProgress;
      const progress = totalBytesExpectedToWrite > 0 ? totalBytesWritten / totalBytesExpectedToWrite : 0;
      onProgress && onProgress({
        progress,
        bytesWritten: totalBytesWritten,
        totalBytes: totalBytesExpectedToWrite,
        formattedTotal: formatBytes(totalBytesExpectedToWrite),
      });
    }
  );

  const promise = (async () => {
    const result = await resumable.downloadAsync();
    if (!result || !result.uri) throw new Error('Download failed');

    // Try to save into the public Movies/Download area via MediaLibrary.
    let finalUri = result.uri;
    try {
      const granted = await ensurePermissions();
      if (granted) {
        const asset = await MediaLibrary.createAssetAsync(result.uri);
        let album = await MediaLibrary.getAlbumAsync('Download');
        if (!album) album = await MediaLibrary.createAlbumAsync('Download', asset, false);
        else await MediaLibrary.addAssetsToAlbumAsync([asset], album, false);
        finalUri = asset.uri;
      }
    } catch (e) {
      // Fall back to the app-local file if media library isn't available.
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Download complete',
        body: `${filename} ${formatBytes(result.headers?.['Content-Length']) || ''}`.trim(),
      },
      trigger: null,
    });

    return { uri: finalUri, filename };
  })();

  return {
    id,
    filename,
    promise,
    cancel: () => resumable.pauseAsync().catch(() => {}),
  };
}

export { formatBytes };
