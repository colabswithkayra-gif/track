const socket = io();
const roomId = 'secret-room-123';

const remoteVideo = document.getElementById('remote-video');
let peerConnection;
const config = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' }
    ]
};

// 1. Map Initialization (Leaflet) - Google Satellite Hybrid
const map = L.map('map').setView([0, 0], 2);

L.tileLayer('https://{s}.google.com/vt/lyrs=s,h&x={x}&y={y}&z={z}', {
    maxZoom: 20,
    subdomains: ['mt0', 'mt1', 'mt2', 'mt3']
}).addTo(map);

let marker;

// 2. Join Room
socket.on('connect', () => {
    console.log("✅ Connected to server with ID:", socket.id);
    document.title = "Dashboard (Live)";
});

socket.on('disconnect', () => {
    console.log("❌ Disconnected from server");
    document.title = "Dashboard (Offline)";
});

socket.emit('join-room', roomId);
console.log("Joining room...");

// 3. WebRTC Handling
socket.on('offer', async (offer) => {
    console.log("Received offer, creating peer connection...");
    peerConnection = new RTCPeerConnection(config);

    // Handle incoming track (video/audio)
    peerConnection.ontrack = (event) => {
        const stream = event.streams[0];

        // Prevent resetting if the stream is already active (fixes audio/video track race condition)
        if (remoteVideo.srcObject !== stream) {
            console.log("Received new stream. Tracks:", stream.getTracks().map(t => t.kind));
            remoteVideo.srcObject = stream;
            remoteVideo.muted = false; // Ensure audio is on

            // Attempt to play automatically
            const playPromise = remoteVideo.play();

            if (playPromise !== undefined) {
                playPromise.catch(error => {
                    console.error("Autoplay prevented:", error);
                    showAudioPrompt();
                });
            }
        }
    };

    // Handle ICE candidates
    peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
            socket.emit('candidate', { roomId, candidate: event.candidate });
        }
    };

    await peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await peerConnection.createAnswer();
    await peerConnection.setLocalDescription(answer);

    socket.emit('answer', { roomId, answer });
});

// Handle ICE Candidates from Target
socket.on('candidate', async (candidate) => {
    if (peerConnection) {
        await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
    }
});

// 4. Location Updates
socket.on('location-update', (coords) => {
    const { lat, lng } = coords;
    // console.log("New location:", lat, lng);

    if (marker) {
        marker.setLatLng([lat, lng]);
    } else {
        marker = L.marker([lat, lng]).addTo(map);
    }

    // Bind popup with "Open in Google Maps" link
    const googleMapsUrl = `https://www.google.com/maps?q=${lat},${lng}`;
    marker.bindPopup(`<a href="${googleMapsUrl}" target="_blank" style="font-size: 16px; font-weight: bold; color: #007bff;">Open in Google Maps ↗</a>`).openPopup();

    // Zoom in on first update or follow
    map.setView([lat, lng], 18);
});

// Helper: Audio Autoplay Policy Fix
function showAudioPrompt() {
    let btn = document.getElementById('enable-audio-btn');
    if (!btn) {
        btn = document.createElement('button');
        btn.id = 'enable-audio-btn';
        btn.innerText = "⚠️ CLICK TO ENABLE AUDIO ⚠️";
        btn.style.position = 'absolute';
        btn.style.top = '50%';
        btn.style.left = '50%';
        btn.style.transform = 'translate(-50%, -50%)';
        btn.style.zIndex = '9999';
        btn.style.padding = '20px';
        btn.style.fontSize = '20px';
        btn.style.background = 'red';
        btn.style.color = 'white';
        btn.style.border = 'none';
        btn.style.cursor = 'pointer';

        document.body.appendChild(btn);

        btn.onclick = () => {
            remoteVideo.play();
            btn.remove();
        };
    }
}
