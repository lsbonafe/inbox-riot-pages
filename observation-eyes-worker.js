/* global importScripts, Vision */
// A dedicated classic worker permits MediaPipe's local WASM loader.
const fetchAsset = self.fetch.bind(self);
self.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input, self.location.href);
  if (url.origin === self.location.origin)
    return fetchAsset(input, { ...init, redirect: "error" });
  if (url.origin === "https://odml.pa.googleapis.com" && url.pathname === "/v1/log")
    return Promise.resolve(new Response(null, { status: 204 }));
  return Promise.reject(new TypeError("Inference assets must be same-origin."));
};

let detector;
self.onmessage = async ({data}) => {
  try {
    if(data.type==='init') {
      // TFLite writes this informational CPU-backend line to stderr.
      const report=console.error.bind(console);
      console.error=(...args)=>String(args[0]).startsWith('INFO: Created TensorFlow Lite XNNPACK delegate') ? console.info(...args) : report(...args);
      importScripts('./vendor/mediapipe/vision-bundle.js');
      const files = await Vision.FilesetResolver.forVisionTasks(new URL('./vendor/mediapipe/wasm',self.location.href).href);
      detector = await Vision.FaceLandmarker.createFromOptions(files,{
        baseOptions:{modelAssetPath:new URL('./vendor/mediapipe/face-landmarker.task',self.location.href).href,delegate:'CPU'},
        runningMode:'VIDEO',numFaces:data.maxFaces,minFaceDetectionConfidence:.65,minFacePresenceConfidence:.65,minTrackingConfidence:.65,
      });
      self.postMessage({type:'ready'});
    } else if(data.type==='frame' && detector) {
      const result=detector.detectForVideo(data.bitmap,data.time);
      self.postMessage({type:'landmarks',faces:result.faceLandmarks,time:data.time,bitmap:data.bitmap},[data.bitmap]);
      data.bitmap=null;
    }
  } catch(error) { self.postMessage({type:'failure',reason:String(error?.message||error)}); }
  finally { data.bitmap?.close(); }
};
