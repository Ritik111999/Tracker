import { PermissionsAndroid, Platform } from 'react-native';
import { pick, types } from '@react-native-documents/picker';
import ImageCropPicker from 'react-native-image-crop-picker';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';

import type { LocalFile } from '../api/types';

async function ensureCameraPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }

  const granted = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.CAMERA,
    {
      title: 'Camera permission',
      message: 'GoaSplit needs camera access to capture receipts and photos.',
      buttonPositive: 'Allow',
      buttonNegative: 'Deny',
    },
  );

  return granted === PermissionsAndroid.RESULTS.GRANTED;
}

export async function capturePhoto(options?: {
  crop?: boolean;
}): Promise<LocalFile | null> {
  const allowed = await ensureCameraPermission();
  if (!allowed) {
    throw new Error('Camera permission was denied.');
  }

  if (options?.crop) {
    try {
      const cropped = await ImageCropPicker.openCamera({
        cropping: true,
        compressImageQuality: 0.85,
        compressImageMaxWidth: 2000,
        compressImageMaxHeight: 2000,
        freeStyleCropEnabled: true,
      });

      return {
        uri: cropped.path,
        name: cropped.filename || `receipt-${Date.now()}.jpg`,
        type: cropped.mime || 'image/jpeg',
        size: cropped.size,
      };
    } catch (error) {
      if (isCancelledError(error)) {
        return null;
      }
      // Fall back to standard image picker if cropper is unavailable
    }
  }

  const result = await launchCamera({
    mediaType: 'photo',
    quality: 0.8,
    maxWidth: 2000,
    maxHeight: 2000,
    includeBase64: false,
  });

  if (result.didCancel || !result.assets?.[0]?.uri) {
    return null;
  }

  const asset = result.assets[0];
  return {
    uri: asset.uri!,
    name: asset.fileName || `photo-${Date.now()}.jpg`,
    type: asset.type || 'image/jpeg',
    size: asset.fileSize,
  };
}

export async function pickImageFromGallery(options?: {
  crop?: boolean;
}): Promise<LocalFile | null> {
  const result = await launchImageLibrary({
    mediaType: 'photo',
    quality: 0.8,
    maxWidth: 2000,
    maxHeight: 2000,
    selectionLimit: 1,
  });

  if (result.didCancel || !result.assets?.[0]?.uri) {
    return null;
  }

  const asset = result.assets[0];
  if (options?.crop) {
    try {
      const cropped = await ImageCropPicker.openCropper({
        path: asset.uri!,
        mediaType: 'photo',
        compressImageQuality: 0.85,
        compressImageMaxWidth: 2000,
        compressImageMaxHeight: 2000,
        freeStyleCropEnabled: true,
      });

      return {
        uri: cropped.path,
        name: cropped.filename || asset.fileName || `receipt-${Date.now()}.jpg`,
        type: cropped.mime || asset.type || 'image/jpeg',
        size: cropped.size ?? asset.fileSize,
      };
    } catch (error) {
      if (isCancelledError(error)) {
        return null;
      }
    }
  }

  return {
    uri: asset.uri!,
    name: asset.fileName || `image-${Date.now()}.jpg`,
    type: asset.type || 'image/jpeg',
    size: asset.fileSize,
  };
}

export async function cropExistingImage(file: LocalFile): Promise<LocalFile | null> {
  if (!file.type.startsWith('image/')) {
    return file;
  }
  try {
    const cropped = await ImageCropPicker.openCropper({
      path: file.uri,
      mediaType: 'photo',
      compressImageQuality: 0.85,
      compressImageMaxWidth: 2000,
      compressImageMaxHeight: 2000,
      freeStyleCropEnabled: true,
    });

    return {
      uri: cropped.path,
      name: cropped.filename || file.name,
      type: cropped.mime || file.type,
      size: cropped.size ?? file.size,
    };
  } catch (error) {
    if (isCancelledError(error)) {
      return null;
    }
    throw error;
  }
}

export async function pickReceiptDocument(): Promise<LocalFile | null> {
  try {
    const [doc] = await pick({
      type: [types.images, types.pdf],
      allowMultiSelection: false,
    });
    if (!doc?.uri) {
      return null;
    }

    return {
      uri: doc.uri,
      name: doc.name || `receipt-${Date.now()}`,
      type: doc.type || 'application/octet-stream',
      size: doc.size ?? undefined,
    };
  } catch (error) {
    if (isCancelledError(error)) {
      return null;
    }
    throw error;
  }
}

function isCancelledError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const code = (error as { code?: string }).code;
  const message = (error as { message?: string }).message ?? '';
  return (
    code === 'E_PICKER_CANCELLED' ||
    code === 'DOCUMENT_PICKER_CANCELED' ||
    /cancel/i.test(message)
  );
}
