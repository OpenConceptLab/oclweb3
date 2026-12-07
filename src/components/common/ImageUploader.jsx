import React, { useState, useCallback, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { DialogActions, DialogContent, TextField } from '@mui/material';
import { get } from 'lodash';
import ReactCrop from 'react-image-crop';
import "react-image-crop/dist/ReactCrop.css";
import Button from './Button';

// Increase pixel density for crop preview quality on retina screens.

const pixelRatio = window.devicePixelRatio || 1;

// We resize the canvas down when saving on retina devices otherwise the image
// will be double or triple the preview size.
/* const getResizedCanvas = (canvas, newWidth, newHeight) => {
 *   const tmpCanvas = document.createElement("canvas");
 *   tmpCanvas.width = newWidth;
 *   tmpCanvas.height = newHeight;
 * 
 *   const ctx = tmpCanvas.getContext("2d");
 *   ctx.drawImage(
 *     canvas,
 *     0,
 *     0,
 *     canvas.width,
 *     canvas.height,
 *     0,
 *     0,
 *     newWidth,
 *     newHeight
 *   );
 * 
 *   return tmpCanvas;
 * }
 *  */
/* const generateDownload = (previewCanvas, crop) => {
 *   if (!crop || !previewCanvas) {
 *     return;
 *   }
 * 
 *   const canvas = getResizedCanvas(previewCanvas, crop.width, crop.height);
 * 
 *   canvas.toBlob(
 *     (blob) => {
 *       const previewUrl = window.URL.createObjectURL(blob);
 * 
 *       const anchor = document.createElement("a");
 *       anchor.download = "cropPreview.png";
 *       anchor.href = URL.createObjectURL(blob);
 *       anchor.click();
 * 
 *       window.URL.revokeObjectURL(previewUrl);
 *     },
 *     "image/png",
 *     1
 *   );
 * }
 *  */

// What a window for an image holds under its title
const ImageUploader = props => {
  const { t } = useTranslation()
  const [fileName, setFileName] = useState(props.defaultName);
  const [upImg, setUpImg] = useState(props.defaultImg);
  const imgRef = useRef(null);
  const previewCanvasRef = useRef(null);
  const startCrop = { unit: "%", width: props.aspect ? 100 : 30, height: props.isCircle || props.aspect ? undefined : 30, aspect: props.aspect || (props.isCircle ? 1 : undefined) };
  const [crop, setCrop] = useState(startCrop);
  const [completedCrop, setCompletedCrop] = useState(null);
  const [base64, setBase64] = useState(null);

  const onSelectFile = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      // There's nothing to upload until the new file has loaded
      setUpImg(undefined);
      setCrop(startCrop);
      setCompletedCrop(null);
      const reader = new FileReader();
      const input = e.target;
      const file = input.files[0];
      reader.addEventListener("load", () => input.files[0] === file && setUpImg(reader.result)); // unless another was chosen since
      setFileName(file.name)
      reader.readAsDataURL(file);
    }
  };

  // Each image starts with its crop in the middle: all of it in the banner's shape, or 30% of it for a logo
  const onLoad = useCallback((img) => {
    imgRef.current = img;
    const aspect = startCrop.aspect;
    let width = img.width * startCrop.width / 100;
    let height = aspect ? width / aspect : img.height * startCrop.height / 100;
    if(height > img.height) {
      height = img.height;
      width = height * aspect;
    }
    const initialCrop = { unit: "px", x: (img.width - width) / 2, y: (img.height - height) / 2, width, height, aspect };
    setCrop(initialCrop);
    setCompletedCrop(initialCrop);
    return false;
  }, [props.aspect, props.isCircle]);

  const uploadImage = () => {
    props.onUpload(base64, fileName)
  }

  useEffect(() => {
    if (!completedCrop || !previewCanvasRef.current || !imgRef.current) {
      return;
    }

    const image = imgRef.current;
    const canvas = previewCanvasRef.current;
    const crop = completedCrop;

    const scaleX = image.naturalWidth / image.width;
    const scaleY = image.naturalHeight / image.height;
    const ctx = canvas.getContext("2d");

    const sourceWidth = crop.width * scaleX;
    const sourceHeight = crop.height * scaleY;
    const outputScale = props.maxOutputWidth ? Math.min(1, props.maxOutputWidth / sourceWidth) : null;
    let outputWidth = outputScale ? Math.round(sourceWidth * outputScale) : crop.width * pixelRatio;
    let outputHeight = outputScale ? Math.round(sourceHeight * outputScale) : crop.height * pixelRatio;
    if(outputScale && props.aspect) { // whole pixels in exactly the shape asked for
      outputHeight = Math.floor(outputWidth / props.aspect);
      outputWidth = Math.round(outputHeight * props.aspect);
    }
    if(outputScale && (outputWidth < 1 || outputHeight < 1)) {
      setBase64(null);
      return;
    }

    canvas.width = outputWidth;
    canvas.height = outputHeight;

    if(outputScale) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, outputWidth, outputHeight);
    }
    ctx.imageSmoothingQuality = "high";

    ctx.drawImage(
      image,
      crop.x * scaleX,
      crop.y * scaleY,
      sourceWidth,
      sourceHeight,
      0,
      0,
      outputWidth,
      outputHeight
    );
    setBase64(outputScale ? canvas.toDataURL("image/jpeg", 0.85) : canvas.toDataURL());
  }, [completedCrop]);

  return (
    <>
      <DialogContent sx={{padding: '16px 0 !important'}}>
        <TextField
          variant="outlined"
          slotProps={{
            htmlInput: {
              type: "file",
              accept: "image/*"
            }
          }}
          onChange={onSelectFile}
        />
        <div style={{marginTop: '10px'}}>
          <ReactCrop
            src={upImg}
            onImageLoaded={onLoad}
            crop={crop}
            onChange={(c) => setCrop(c)}
            onComplete={(c) => setCompletedCrop(c)}
            crossorigin='Anonymous'
            circularCrop={props.isCircle}
          />
        </div>
        <div style={{display: 'none'}}>
          <canvas
            ref={previewCanvasRef}
            style={{
              width: Math.round(get(completedCrop, 'width', 0)),
              height: Math.round(get(completedCrop, 'height', 0))
            }}
          />
        </div>
      </DialogContent>
      <DialogActions sx={{p: 0}}>
        <Button onClick={props.onCancel} label={t('common.cancel')} />
        <Button
          color='primary'
          disabled={!base64 || !get(completedCrop, 'width') || !get(completedCrop, 'height')}
          onClick={uploadImage}
          label={t('common.upload')}
        />
      </DialogActions>
    </>
  );
}

export default ImageUploader;
