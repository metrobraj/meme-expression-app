//the brain of our operation
//const is constant, that creates the variable
//document refers to the html webpage as an object
//getelementbyid is a function that searches thru html file, finds the elements we need to find
const webcamElement = document.getElementById("webcam");
const memework = document.getElementById("memedisplay");
//this is for the green skeleton lines on ur hand which look cool ig
const canvasElement = document.getElementById("output_canvas");
const canvasCtx = canvasElement.getContext("2d");
//this is our hands instance, an ai object - hand tracking engine
const hands = new Hands({
    //this will redirect to the link when mediapipe needs extra model data and stuff
    locateFile: (file) => {
        return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
    }
});
//this confirms precision of our ai detector
hands.setOptions({
    maxNumHands: 2,
    //model complexity is basically 0 or 1, where
    //zero is fastest, while 1 is full/accurate. we'll get better precision with 1
    modelComplexity: 1,
    //ranges from 0-1. this defines how confident the ai must be on a range of 0-100%
    //the ai must be 50% confident that it detects the hand
    minDetectionConfidence: 0.5,
    //this sets the confidence required to keep tracking the hand
    minTrackingConfidence: 0.5
});

function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

function describeHand(landmarks, width, height) {
    // use pixels so horizontal and vertical distances have the same scale.
    const points = landmarks.map(p => ({ x: p.x * width, y: p.y * height }));
    const wrist = points[0];
    const palm = Math.max(1, distance(wrist, points[9]), distance(points[5], points[17]));
    // compare a fingertip's reach with the distance along its joints.
    function extended(tip) {
        const base = points[tip - 3];
        const joint = points[tip - 2];
        const reach = distance(base, points[tip]);
        const length = distance(base, joint) + distance(joint, points[tip]);
        return reach > 0.88 * length && reach > 0.38 * palm &&
            distance(wrist, points[tip]) > distance(wrist, joint) + 0.12 * palm;
    }
    const [index, middle, ring, pinky] = [8, 12, 16, 20].map(extended);
    return { points, palm, index, middle, ring, pinky };
}

function praying(a, b) {
    const upright = hand => hand.index && hand.middle &&
        hand.points[12].y < hand.points[9].y - 0.45 * hand.palm;
    const scale = (a.palm + b.palm) / 2;
    return upright(a) && upright(b) &&
        distance(a.points[12], b.points[12]) < 0.65 * scale &&
        distance(a.points[9], b.points[9]) < 1.25 * scale;
}

function reaction(hand, width, height) {
    const { points: p, palm, index, middle, ring, pinky } = hand;
    const thumbOut = distance(p[4], p[5]) > 0.62 * palm &&
        distance(p[4], p[17]) > 1.15 * palm;
    if (thumbOut && pinky && !index && !middle && !ring) return "callme.jpg";
    if (index && middle && !ring && !pinky &&
        distance(p[8], p[12]) > 0.38 * palm) return "happy.jpg";

    if (index && !middle && !ring && !pinky) {
        const dx = p[8].x - p[5].x;
        const dy = p[8].y - p[5].y;
        // Hands alone can't locate a face. Assume a centered, seated user.
        const centered = Math.abs(p[8].x / width - 0.5) < 0.18;
        const inward = dx * (width / 2 - p[5].x) > 0;
        if (centered && inward && Math.abs(dx) > 0.4 * Math.abs(dy)) {
            const y = p[8].y / height;
            if (y >= 0.60) return "me.webp";
            if (y >= 0.30 && dy < 0) return "monkey.jpg";
        }
        if (p[8].y < p[6].y) return "nerd.jpg";
    }

    // Keep the original salute orientation, requiring an open hand.
    if (index && middle && ring && pinky &&
        p[8].y > p[12].y && p[6].y > p[10].y) return "freedom.gif";
    return null;
}

function detect(landmarks, width, height) {
    const tracked = landmarks.map(hand => describeHand(hand, width, height));
    if (tracked.length === 2 && praying(...tracked)) return "pray.jpg";
    for (const hand of tracked) {
        const meme = reaction(hand, width, height);
        if (meme) return meme;
    }
    return "default stare.jpg";
}

let pendingMeme;
let frames = 0;
hands.onResults(results => {
    const landmarks = results.multiHandLandmarks || [];
    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
    for (const hand of landmarks) {
        drawConnectors(canvasCtx, hand, HAND_CONNECTIONS, { color: "#00FF00", lineWidth: 1 });
        drawLandmarks(canvasCtx, hand, { color: "#ff0000", lineWidth: 0.5, radius: 2 });
    }
    const meme = detect(landmarks, webcamElement.videoWidth || 640, webcamElement.videoHeight || 480);
    // Ignore single-frame glitches and avoid restarting the GIF.
    frames = meme === pendingMeme ? frames + 1 : 1;
    pendingMeme = meme;
    const src = "assets/" + meme;
    if (frames >= 2 && memework.getAttribute("src") !== src) memework.src = src;
});

//we now link our webcam stream
//async means the js pauses till webcam perms are allowed without crashing the site.
async function webcamreq(){
    //our safety net
    try{
        //this gains access to hardware, video:true means we only need video, await means to wait till perms are granted
        const stream = await navigator.mediaDevices.getUserMedia({video:true});
        //stream holds live cam data

        webcamElement.srcObject = stream;
        //the mediapipe cam loop begins here
        const camera = new Camera(webcamElement, {
            onFrame: async() => {
                await hands.send({ image:webcamElement});
            },
            width:640,
            height:480
        });
        await camera.start();
    } catch(error){
        console.error("Oops! we could not access your webcam. Maybe you forgot to give permission?\nWhat went wrong?", error);
    }
}
webcamreq();