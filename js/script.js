document.addEventListener('DOMContentLoaded', () => {

    // --- State Variables ---
    let userName = "Jugador Anónimo";
    let historyData = [];
    
    // Canvas & Context
    const canvas = document.getElementById('game-canvas');
    const ctx = canvas.getContext('2d');
    const container = document.getElementById('canvas-container');
    const overlay = document.getElementById('feedback-overlay');
    
    // UI Elements
    const tolScale = document.getElementById('tol-scale');
    const lenScale = document.getElementById('len-scale');
    const tolVal = document.getElementById('tol-val');
    const lenVal = document.getElementById('len-val');
    const liveAccuracy = document.getElementById('live-accuracy');
    const lblUsername = document.getElementById('lbl-username');
    const penOnlyMode = document.getElementById('pen-only-mode');
    
    // Modals
    const loginModal = document.getElementById('login-modal');
    const resultModal = document.getElementById('result-modal');
    const historyModal = document.getElementById('history-modal');
    
    // Game Physics & State
    let blueLinePoints = [];
    let isDrawing = false;
    let activePointerId = null;
    let activePointerType = null;
    let lastX = 0, lastY = 0;
    
    let pointsTotal = 0;
    let pointsIn = 0;
    let currentTargetIndex = 0;
    
    let startTime = null;
    let levelCompleted = false;
    let alreadyLogged = false;
    let lastLineLength = 300;
    
    let canvasRect;

    // --- Initialization ---
    init();

    function init() {
        // Load history from localStorage
        loadHistory();
        
        // Setup Resize Listener
        window.addEventListener('resize', resizeCanvas);
        resizeCanvas();

        // Setup Event Listeners
        setupEventListeners();
    }

    function resizeCanvas() {
        // Obtenemos dimensiones reales del contenedor
        const rect = container.getBoundingClientRect();
        canvas.width = rect.width;
        canvas.height = rect.height;
        canvasRect = canvas.getBoundingClientRect();
        
        // Redibujar si hay puntos
        if (blueLinePoints.length > 0 && !isDrawing && !startTime) {
            // Un resize destructivo podría requerir regenerar la línea para que quede al centro.
            // Por simplicidad, la regeneramos si no se ha empezado.
            drawCurls();
        }
    }

    function setupEventListeners() {
        // Sliders
        tolScale.addEventListener('input', (e) => tolVal.textContent = e.target.value);
        lenScale.addEventListener('input', (e) => lenVal.textContent = e.target.value);

        // Buttons
        document.getElementById('btn-start').addEventListener('click', () => {
            const inputName = document.getElementById('username-input').value.trim();
            if (inputName) userName = inputName;
            lblUsername.textContent = userName;
            loginModal.classList.remove('active');
            drawCurls();
        });
        
        document.getElementById('btn-draw').addEventListener('click', drawCurls);
        document.getElementById('btn-history').addEventListener('click', showHistory);
        document.getElementById('btn-close-history').addEventListener('click', () => historyModal.classList.remove('active'));
        
        document.getElementById('btn-next-level').addEventListener('click', () => {
            resultModal.classList.remove('active');
            drawCurls();
        });
        document.getElementById('btn-close-result').addEventListener('click', () => {
             resultModal.classList.remove('active');
        });
        
        document.getElementById('btn-clear-history').addEventListener('click', () => {
            if (confirm("¿Estás seguro que deseas vaciar todo el historial de puntuaciones? Esta acción no se puede deshacer.")) {
                localStorage.removeItem('curvasHistory');
                historyData = [];
                renderHistoryTable();
            }
        });

        // Toggle Sort in History
        let sortDesc = true;
        document.getElementById('sort-score').addEventListener('click', () => {
            sortDesc = !sortDesc;
            document.getElementById('sort-score').textContent = sortDesc ? "Puntaje ▼" : "Puntaje ▲";
            
            historyData.sort((a, b) => {
                return sortDesc ? (b.score_global - a.score_global) : (a.score_global - b.score_global);
            });
            renderHistoryTable();
        });

        // Touch & Mouse Events for Canvas
        // Usamos PointerEvents que unifican Touch, Pen y Mouse.
        canvas.addEventListener('pointerdown', onDrawStart);
        window.addEventListener('pointermove', onDrawMotion);
        window.addEventListener('pointerup', onDrawRelease);
        
        // Prevenir pull-to-refresh en el canvas
        canvas.addEventListener('touchstart', (e) => e.preventDefault(), {passive: false});
        canvas.addEventListener('touchmove', (e) => e.preventDefault(), {passive: false});
    }

    // --- Core Logic ---

    function drawCurls() {
        if (!alreadyLogged && pointsTotal > 0 && !levelCompleted) {
            logCurrentAttempt(false);
        }

        startTime = null;
        levelCompleted = false;
        alreadyLogged = false;
        pointsTotal = 0;
        pointsIn = 0;
        currentTargetIndex = 0;
        lastLineLength = parseInt(lenScale.value);
        
        updateScoreDisplay();
        
        const w = canvas.width;
        const h = canvas.height;
        
        ctx.clearRect(0, 0, w, h);
        overlay.className = '';
        
        let x = w / 2;
        let y = h / 2;
        
        blueLinePoints = [{x, y}];
        
        let angle = Math.random() * Math.PI * 2;
        let speed = 6.0 + Math.random() * 6.0;
        let targetW = -0.08 + Math.random() * 0.16;
        let angularVelocity = 0.0;
        
        let stepsToChange = 50 + Math.floor(Math.random() * 250);
        let steps = lastLineLength;
        
        const margin = 50;

        for (let i = 0; i < steps; i++) {
            x += speed * Math.cos(angle);
            y += speed * Math.sin(angle);
            
            if (x < margin || x > w - margin || y < margin || y > h - margin) {
                let centerAngle = Math.atan2(h / 2 - y, w / 2 - x);
                let diff = (centerAngle - angle);
                diff = (diff + Math.PI) % (2 * Math.PI) - Math.PI;
                angle += diff * 0.15;
                angularVelocity *= 0.5;
                stepsToChange = 0;
            }
            
            x = Math.max(10, Math.min(w - 10, x));
            y = Math.max(10, Math.min(h - 10, y));
            
            blueLinePoints.push({x, y});
            
            stepsToChange--;
            if (stepsToChange <= 0) {
                speed = 6.0 + Math.random() * 6.0;
                targetW = -0.08 + Math.random() * 0.16;
                stepsToChange = 30 + Math.floor(Math.random() * 220);
            }
            
            angularVelocity += (targetW - angularVelocity) * 0.02;
            angle += angularVelocity;
        }

        renderCurve();
    }

    function renderCurve() {
        if (blueLinePoints.length === 0) return;
        
        ctx.beginPath();
        ctx.moveTo(blueLinePoints[0].x, blueLinePoints[0].y);
        for(let i=1; i<blueLinePoints.length; i++){
            ctx.lineTo(blueLinePoints[i].x, blueLinePoints[i].y);
        }
        ctx.strokeStyle = "rgba(59, 130, 246, 0.8)"; // Blue
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke();

        // Start / End markers
        if (blueLinePoints.length > 4) {
            const start = blueLinePoints[0];
            const end = blueLinePoints[blueLinePoints.length - 1];
            
            ctx.font = "bold 12px Outfit, sans-serif";
            ctx.textAlign = "center";
            
            // Start
            ctx.beginPath();
            ctx.arc(start.x, start.y, 8, 0, Math.PI * 2);
            ctx.fillStyle = "#a8ffb2";
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = "#1a1a2e";
            ctx.stroke();
            ctx.fillStyle = "#10b981";
            ctx.fillText("INICIO", start.x, start.y - 15);
            
            // End
            ctx.beginPath();
            ctx.arc(end.x, end.y, 8, 0, Math.PI * 2);
            ctx.fillStyle = "#ffb2a8";
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = "#ef4444";
            ctx.fillText("FIN", end.x, end.y - 15);
        }
    }

    function getMousePos(e) {
        // Handle Pointer/Touch Events precisely based on canvas physical bounds
        canvasRect = canvas.getBoundingClientRect();
        return {
            x: e.clientX - canvasRect.left,
            y: e.clientY - canvasRect.top
        };
    }

    function onDrawStart(e) {
        if (levelCompleted) return;
        
        // --- STRICT PEN MODE ---
        // Si el usuario activó la caja, bloquea dedos manos y palmas 100%. Solo stylus.
        if (penOnlyMode && penOnlyMode.checked && e.pointerType !== 'pen') {
            return;
        }
        
        // --- Palm Rejection ---
        // Si el usuario toca con la mano mientras ya está dibujando...
        if (isDrawing) {
            if (activePointerType === 'pen') {
                return; // El lápiz tiene control absoluto, ignoramos la palma.
            } else if (e.pointerType === 'pen') {
                // Si estaba registrando la palma y de pronto toca el lápiz, el lápiz "roba" el control.
            } else {
                return; // Es otro dedo o palma, ignorar.
            }
        }
        // Si no es un lápiz, revisamos si el dispositivo reporta un área de toque gigante (suele ser la palma)
        // En tablets, un toque normal tiene un width/height pequeño (ej: < 30)
        // Si es la palma pura de golpe, width y height suelen ser grandes. Lo ignoramos.
        if (e.pointerType !== 'pen' && (e.width > 50 || e.height > 50)) {
            return;
        }

        activePointerId = e.pointerId;
        activePointerType = e.pointerType;
        isDrawing = true;
        
        const pos = getMousePos(e);
        
        if (!startTime) {
            startTime = Date.now();
        }
        
        lastX = pos.x;
        lastY = pos.y;
        
        // Find best index
        if (blueLinePoints.length > 0) {
            let minDistSq = Infinity;
            let bestIdx = 0;
            
            if (currentTargetIndex > 0) {
                let startIdx = Math.max(0, currentTargetIndex - 50);
                let endIdx = Math.min(blueLinePoints.length, currentTargetIndex + 50);
                for(let i=startIdx; i<endIdx; i++) {
                    let p = blueLinePoints[i];
                    let d = Math.pow(pos.x - p.x, 2) + Math.pow(pos.y - p.y, 2);
                    if (d < minDistSq) { minDistSq = d; bestIdx = i;}
                }
            } else {
                let endIdx = Math.min(blueLinePoints.length, 100);
                for(let i=0; i<endIdx; i++) {
                    let p = blueLinePoints[i];
                    let d = Math.pow(pos.x - p.x, 2) + Math.pow(pos.y - p.y, 2);
                    if (d < minDistSq) { minDistSq = d; bestIdx = i;}
                }
            }
            currentTargetIndex = bestIdx;
        }
        
        checkDeviation(pos.x, pos.y);
    }

    function onDrawMotion(e) {
        if (!isDrawing || levelCompleted) return;
        
        // Bloquear toques adicionales o palmas
        if (e.pointerId !== activePointerId) return;
        
        const pos = getMousePos(e);
        
        if (Math.abs(pos.x - lastX) >= 2 || Math.abs(pos.y - lastY) >= 2) {
            ctx.beginPath();
            ctx.moveTo(lastX, lastY);
            ctx.lineTo(pos.x, pos.y);
            ctx.strokeStyle = "#10b981"; // User draw line green
            ctx.lineWidth = 5;
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.stroke();
            
            const dx = pos.x - lastX;
            const dy = pos.y - lastY;
            const distDragged = Math.sqrt(dx*dx + dy*dy);
            
            lastX = pos.x;
            lastY = pos.y;
            checkDeviation(pos.x, pos.y, distDragged);
        }
    }

    function onDrawRelease(e) {
        if (e.pointerId !== activePointerId) return; // Ignore other fingers/palm letting go
        
        isDrawing = false;
        activePointerId = null;
        activePointerType = null;
        overlay.className = '';
    }

    function checkDeviation(px, py, distDragged = 0) {
        if (blueLinePoints.length === 0) return;
        
        pointsTotal++;
        
        let lookahead = 30;
        if (distDragged > 0) {
            lookahead = Math.floor(distDragged / 3.0) + 20;
        }
        
        let startIdx = Math.max(0, currentTargetIndex - 20);
        let endIdx = Math.min(blueLinePoints.length, currentTargetIndex + lookahead);
        
        let minDistSq = Infinity;
        let localBestIdx = startIdx;
        
        for (let i = startIdx; i < endIdx; i++) {
            let p = blueLinePoints[i];
            let d = Math.pow(px - p.x, 2) + Math.pow(py - p.y, 2);
            if (d < minDistSq) {
                minDistSq = d;
                localBestIdx = i;
            }
        }
        
        currentTargetIndex = localBestIdx;
        let dist = Math.sqrt(minDistSq);
        let tolerance = parseInt(tolScale.value);
        
        if (dist > tolerance) {
            overlay.className = 'feedback-error';
        } else {
            pointsIn++;
            overlay.className = '';
        }
        
        updateScoreDisplay();
        
        // Target reach detection
        if (!levelCompleted && localBestIdx >= blueLinePoints.length - 15) {
            let endP = blueLinePoints[blueLinePoints.length - 1];
            if (Math.pow(px - endP.x, 2) + Math.pow(py - endP.y, 2) <= 225) { // 15px radius circle
                finishLevel();
            }
        }
    }

    function updateScoreDisplay() {
        if (pointsTotal === 0) {
            liveAccuracy.textContent = "100%";
            return;
        }
        let acc = (pointsIn / pointsTotal) * 100;
        liveAccuracy.textContent = acc.toFixed(1) + "%";
        
        if (acc < 50) liveAccuracy.style.color = "var(--danger-color)";
        else liveAccuracy.style.color = "var(--success-color)";
    }

    function finishLevel() {
        levelCompleted = true;
        isDrawing = false;
        overlay.className = '';
        
        const timeElapsed = (Date.now() - startTime) / 1000.0;
        const accuracy = (pointsIn / Math.max(1, pointsTotal)) * 100;
        const longitud = lastLineLength;
        const tolerancia = parseInt(tolScale.value);
        const speed = longitud / Math.max(1, timeElapsed);
        
        const scoreGlobal = Math.floor((speed / tolerancia) * accuracy * 5);
        
        logCurrentAttempt(true, timeElapsed, accuracy, scoreGlobal);
        
        // Update Result Modal
        document.getElementById('res-accuracy').textContent = accuracy.toFixed(1) + "%";
        document.getElementById('res-time').textContent = timeElapsed.toFixed(1) + "s";
        document.getElementById('res-speed').textContent = speed.toFixed(0) + " pts/s";
        document.getElementById('res-score').textContent = scoreGlobal;
        
        resultModal.classList.add('active');
    }

    // --- History & Persistence ---

    function logCurrentAttempt(completed, timeElapsedFallback, accuracyFallback, scoreFallback) {
        if (alreadyLogged) return;
        
        const now = new Date();
        const dateStr = now.getFullYear() + "-" + 
            String(now.getMonth()+1).padStart(2, '0') + "-" + 
            String(now.getDate()).padStart(2, '0') + " " + 
            String(now.getHours()).padStart(2, '0') + ":" + 
            String(now.getMinutes()).padStart(2, '0');
            
        let accuracy = accuracyFallback !== undefined ? accuracyFallback : ((pointsIn / pointsTotal) * 100);
        let timeElapsed = timeElapsedFallback !== undefined ? timeElapsedFallback : (startTime ? (Date.now() - startTime)/1000 : 0);
        let longitud = lastLineLength;
        let tolerancia = parseInt(tolScale.value);
        
        let scoreGlobal = scoreFallback;
        if (scoreGlobal === undefined) {
            let speed = longitud / Math.max(1, timeElapsed);
            scoreGlobal = Math.floor((speed / tolerancia) * accuracy * 5);
        }

        const record = {
            nombre: userName,
            fecha_hora: dateStr,
            longitud: longitud,
            tolerancia: tolerancia,
            precision: accuracy,
            tiempo_segundos: timeElapsed,
            score_global: isNaN(scoreGlobal) ? 0 : scoreGlobal,
            completado: completed
        };
        
        historyData.push(record);
        saveHistory();
        alreadyLogged = true;
    }

    function saveHistory() {
        try {
            localStorage.setItem('curvasHistory', JSON.stringify(historyData));
        } catch (e) {
            console.error("Storage error", e);
        }
    }

    function loadHistory() {
        try {
            const raw = localStorage.getItem('curvasHistory');
            if (raw) {
                historyData = JSON.parse(raw);
            }
        } catch (e) {
            historyData = [];
        }
    }

    function showHistory() {
        renderHistoryTable();
        historyModal.classList.add('active');
    }

    function renderHistoryTable() {
        const tbody = document.getElementById('history-tbody');
        tbody.innerHTML = '';
        
        // Clonamos y ordenamos por defecto (como en Python)
        let renderData = [...historyData];
        // Asumiendo sortDesc actual (por defecto en el botón inicial)
        
        renderData.forEach(item => {
            const tr = document.createElement('tr');
            
            const check = item.completado ? `<span style="color:var(--success-color)">✓</span>` : `<span style="color:var(--danger-color)">✗</span>`;
            
            tr.innerHTML = `
                <td>${check} ${item.nombre}</td>
                <td>${item.fecha_hora}</td>
                <td>${item.longitud}</td>
                <td>${item.tolerancia}</td>
                <td>${item.precision.toFixed(1)}%</td>
                <td>${item.tiempo_segundos.toFixed(1)}s</td>
                <td style="font-weight:bold; color:var(--accent-color)">${item.score_global}</td>
            `;
            tbody.appendChild(tr);
        });
    }

});
