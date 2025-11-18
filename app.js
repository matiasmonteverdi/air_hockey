// ============================================
// APP.JS - Air Hockey Game Logic with AI
// ============================================

// ==================== CONFIGURATION MODULE ====================
const CONFIG = {
    CANVAS: { WIDTH: 800, HEIGHT: 500 },
    PADDLE: { SIZE: 50, SPEED: 8, OFFSET: 60 },
    PUCK: { SIZE: 20, INITIAL_SPEED: 5, MAX_SPEED: 12 },
    GOAL: { WIDTH: 40, HEIGHT: 105 },
    WINNING_SCORE: 7,
    COLORS: {
        player1: '#3498db',
        player2: '#e74c3c',
        puck: '#f39c12',
        field: '#2c3e50',
        line: '#34495e'
    },
    AI: {
        EASY: { SPEED: 4, REACTION_TIME: 300, ACCURACY: 0.6, PREDICTION: 0.3 },
        MEDIUM: { SPEED: 6, REACTION_TIME: 150, ACCURACY: 0.8, PREDICTION: 0.6 },
        HARD: { SPEED: 7.5, REACTION_TIME: 50, ACCURACY: 0.95, PREDICTION: 0.9 }
    }
};

// ==================== PHYSICS ENGINE MODULE ====================
class PhysicsEngine {
    static checkCircleCollision(obj1, obj2) {
        const dx = obj1.x - obj2.x;
        const dy = obj1.y - obj2.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        return distance < (obj1.size + obj2.size) / 2;
    }

    static handlePaddleCollision(puck, paddle) {
        const dx = puck.x - paddle.x;
        const dy = puck.y - paddle.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const minDist = (puck.size + paddle.size) / 2;

        if (distance < minDist) {
            const angle = Math.atan2(dy, dx);
            const targetX = paddle.x + Math.cos(angle) * minDist;
            const targetY = paddle.y + Math.sin(angle) * minDist;

            puck.x = targetX;
            puck.y = targetY;

            const speed = Math.sqrt(puck.vx * puck.vx + puck.vy * puck.vy);
            const newSpeed = Math.min(speed * 1.1, CONFIG.PUCK.MAX_SPEED);

            puck.vx = Math.cos(angle) * newSpeed;
            puck.vy = Math.sin(angle) * newSpeed;
        }
    }

    static checkWallCollision(puck, width, height) {
        if (puck.x - puck.size / 2 < 0 || puck.x + puck.size / 2 > width) {
            puck.vx *= -0.95;
            puck.x = Math.max(puck.size / 2, Math.min(width - puck.size / 2, puck.x));
        }
        if (puck.y - puck.size / 2 < 0 || puck.y + puck.size / 2 > height) {
            puck.vy *= -0.95;
            puck.y = Math.max(puck.size / 2, Math.min(height - puck.size / 2, puck.y));
        }
    }

    static predictPuckPosition(puck, steps = 100) {
        let px = puck.x;
        let py = puck.y;
        let pvx = puck.vx;
        let pvy = puck.vy;

        for (let i = 0; i < steps; i++) {
            px += pvx;
            py += pvy;
            pvx *= 0.998;
            pvy *= 0.998;

            if (px < 0 || px > CONFIG.CANVAS.WIDTH) pvx *= -0.95;
            if (py < 0 || py > CONFIG.CANVAS.HEIGHT) pvy *= -0.95;
        }

        return { x: px, y: py };
    }
}

// ==================== GAME ENTITIES ====================
class Paddle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.size = CONFIG.PADDLE.SIZE;
        this.color = color;
        this.vx = 0;
        this.vy = 0;
    }

    update(keys, leftKey, rightKey, upKey, downKey, width, height) {
        this.vx = 0;
        this.vy = 0;

        if (keys[leftKey]) this.vx = -CONFIG.PADDLE.SPEED;
        if (keys[rightKey]) this.vx = CONFIG.PADDLE.SPEED;
        if (keys[upKey]) this.vy = -CONFIG.PADDLE.SPEED;
        if (keys[downKey]) this.vy = CONFIG.PADDLE.SPEED;

        this.x += this.vx;
        this.y += this.vy;

        this.x = Math.max(this.size / 2, Math.min(width - this.size / 2, this.x));
        this.y = Math.max(this.size / 2, Math.min(height - this.size / 2, this.y));
    }

    draw(ctx) {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 3;
        ctx.stroke();
    }
}

class Puck {
    constructor(x, y) {
        this.size = CONFIG.PUCK.SIZE;
        this.reset(x, y);
    }

    reset(x, y) {
        this.x = x;
        this.y = y;
        const angle = (Math.random() - 0.5) * Math.PI / 2;
        const direction = Math.random() < 0.5 ? 1 : -1;
        this.vx = Math.cos(angle) * CONFIG.PUCK.INITIAL_SPEED * direction;
        this.vy = Math.sin(angle) * CONFIG.PUCK.INITIAL_SPEED * direction;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.vx *= 0.998;
        this.vy *= 0.998;
    }

    draw(ctx) {
        ctx.fillStyle = CONFIG.COLORS.puck;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
    }
}

// ==================== AI MODULE ====================
class AIPlayer {
    constructor(paddle, difficulty = 'medium') {
        this.paddle = paddle;
        this.setDifficulty(difficulty);
        this.targetX = paddle.x;
        this.targetY = paddle.y;
        this.lastUpdate = Date.now();
        this.defensiveZone = CONFIG.CANVAS.WIDTH * 0.7;
    }

    setDifficulty(difficulty) {
        this.config = CONFIG.AI[difficulty.toUpperCase()];
    }

    update(puck, width, height) {
        const now = Date.now();

        // Tiempo de reacción
        if (now - this.lastUpdate < this.config.REACTION_TIME) {
            this.moveToTarget(width, height);
            return;
        }

        this.lastUpdate = now;

        // Si el disco se mueve hacia la IA
        if (puck.vx > 0) {
            // Predecir posición futura del disco
            const prediction = PhysicsEngine.predictPuckPosition(puck, this.config.PREDICTION * 100);

            // Añadir error basado en precisión
            const errorX = (Math.random() - 0.5) * (1 - this.config.ACCURACY) * 100;
            const errorY = (Math.random() - 0.5) * (1 - this.config.ACCURACY) * 150;

            this.targetX = prediction.x + errorX;
            this.targetY = prediction.y + errorY;
        } else {
            // Posición defensiva
            const centerX = width - CONFIG.PADDLE.OFFSET;
            const centerY = height / 2;

            this.targetX = centerX + (Math.random() - 0.5) * 50;
            this.targetY = centerY + (Math.random() - 0.5) * 100;
        }

        this.moveToTarget(width, height);
    }

    moveToTarget(width, height) {
        const dx = this.targetX - this.paddle.x;
        const dy = this.targetY - this.paddle.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance > 5) {
            const speed = this.config.SPEED;
            this.paddle.vx = (dx / distance) * speed;
            this.paddle.vy = (dy / distance) * speed;

            this.paddle.x += this.paddle.vx;
            this.paddle.y += this.paddle.vy;

            // Limitar movimiento a la zona defensiva
            this.paddle.x = Math.max(this.defensiveZone, Math.min(width - this.paddle.size / 2, this.paddle.x));
            this.paddle.y = Math.max(this.paddle.size / 2, Math.min(height - this.paddle.size / 2, this.paddle.y));
        }
    }
}

// ==================== RENDERER MODULE ====================
class Renderer {
    static drawField(ctx, width, height) {
        ctx.fillStyle = CONFIG.COLORS.field;
        ctx.fillRect(0, 0, width, height);

        ctx.strokeStyle = CONFIG.COLORS.line;
        ctx.lineWidth = 3;
        ctx.setLineDash([15, 15]);
        ctx.beginPath();
        ctx.moveTo(width / 2, 0);
        ctx.lineTo(width / 2, height);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.beginPath();
        ctx.arc(width / 2, height / 2, 80, 0, Math.PI * 2);
        ctx.stroke();
    }

    static drawGoals(ctx, width, height) {
        const goalY = (height - CONFIG.GOAL.HEIGHT) / 2;

        ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.fillRect(0, goalY, CONFIG.GOAL.WIDTH / 3, CONFIG.GOAL.HEIGHT);
        ctx.fillRect(width - CONFIG.GOAL.WIDTH / 3, goalY, CONFIG.GOAL.WIDTH / 3, CONFIG.GOAL.HEIGHT);

        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.strokeRect(0, goalY, CONFIG.GOAL.WIDTH / 3, CONFIG.GOAL.HEIGHT);
        ctx.strokeRect(width - CONFIG.GOAL.WIDTH / 3, goalY, CONFIG.GOAL.WIDTH / 3, CONFIG.GOAL.HEIGHT);
    }
}

// ==================== GAME MANAGER ====================
class GameManager {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.keys = {};
        this.scores = { player1: 0, player2: 0 };
        this.gameState = 'menu';
        this.animationId = null;
        this.vsAI = false;
        this.aiPlayer = null;
        this.aiDifficulty = 'medium';

        this.initEntities();
        this.initEventListeners();
    }

    initEntities() {
        const { WIDTH, HEIGHT } = CONFIG.CANVAS;
        this.paddle1 = new Paddle(CONFIG.PADDLE.OFFSET, HEIGHT / 2, CONFIG.COLORS.player1);
        this.paddle2 = new Paddle(WIDTH - CONFIG.PADDLE.OFFSET, HEIGHT / 2, CONFIG.COLORS.player2);
        this.puck = new Puck(WIDTH / 2, HEIGHT / 2);
    }

    initEventListeners() {
        document.addEventListener('keydown', (e) => this.handleKeyDown(e));
        document.addEventListener('keyup', (e) => this.handleKeyUp(e));

        document.getElementById('start2PBtn').addEventListener('click', () => this.startGame(false));
        document.getElementById('startVsAIBtn').addEventListener('click', () => this.startGame(true));
        document.getElementById('resumeBtn').addEventListener('click', () => this.resumeGame());
        document.getElementById('menuBtn').addEventListener('click', () => this.showMenu());
        document.getElementById('rematchBtn').addEventListener('click', () => this.startGame(this.vsAI));
        document.getElementById('backMenuBtn').addEventListener('click', () => this.showMenu());

        // Dificultad de IA
        document.querySelectorAll('input[name="difficulty"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                this.aiDifficulty = e.target.value;
            });
        });
    }

    handleKeyDown(e) {
        this.keys[e.key.toLowerCase()] = true;
        if (e.key === 'Escape' && this.gameState === 'playing') {
            this.pauseGame();
        }
    }

    handleKeyUp(e) {
        this.keys[e.key.toLowerCase()] = false;
    }

    startGame(vsAI = false) {
        this.vsAI = vsAI;
        this.scores = { player1: 0, player2: 0 };
        this.updateScoreDisplay();
        this.initEntities();

        if (vsAI) {
            this.aiPlayer = new AIPlayer(this.paddle2, this.aiDifficulty);
            document.getElementById('player2Label').textContent = '🤖 IA';
        } else {
            this.aiPlayer = null;
            document.getElementById('player2Label').textContent = 'Jugador 2';
        }

        this.gameState = 'playing';
        this.showScreen('gameScreen');
        this.gameLoop();
    }

    pauseGame() {
        this.gameState = 'paused';
        document.getElementById('pauseOverlay').style.display = 'block';
    }

    resumeGame() {
        this.gameState = 'playing';
        document.getElementById('pauseOverlay').style.display = 'none';
        this.gameLoop();
    }

    showMenu() {
        this.gameState = 'menu';
        this.showScreen('menuScreen');
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
        }
    }

    showGameOver(winner) {
        this.gameState = 'gameover';
        this.showScreen('gameOverScreen');

        const header = document.getElementById('victoryHeader');
        const winnerText = document.getElementById('winnerText');
        const finalScore = document.getElementById('finalScore');

        if (winner === 'player1') {
            header.className = 'card-header text-white text-center py-4 bg-player1';
            winnerText.textContent = '🔵 Jugador 1 gana!';
        } else {
            header.className = 'card-header text-white text-center py-4 bg-player2';
            winnerText.textContent = this.vsAI ? '🤖 IA gana!' : '🔴 Jugador 2 gana!';
        }

        finalScore.textContent = `${this.scores.player1} - ${this.scores.player2}`;
    }

    showScreen(screenId) {
        document.getElementById('menuScreen').style.display = 'none';
        document.getElementById('gameScreen').style.display = 'none';
        document.getElementById('gameOverScreen').style.display = 'none';
        document.getElementById('pauseOverlay').style.display = 'none';
        document.getElementById(screenId).style.display = 'block';
    }

    updateScoreDisplay() {
        document.getElementById('score1').textContent = this.scores.player1;
        document.getElementById('score2').textContent = this.scores.player2;
    }

    checkGoal() {
        const { WIDTH, HEIGHT } = CONFIG.CANVAS;
        const goalY = (HEIGHT - CONFIG.GOAL.HEIGHT) / 2;

        // Goal para jugador 2 / IA
        if (this.puck.x < CONFIG.GOAL.WIDTH / 3 &&
            this.puck.y > goalY &&
            this.puck.y < goalY + CONFIG.GOAL.HEIGHT) {
            this.scores.player2++;
            this.updateScoreDisplay();

            if (this.scores.player2 >= CONFIG.WINNING_SCORE) {
                this.showGameOver('player2');
                return;
            }

            this.puck.reset(WIDTH / 2, HEIGHT / 2);
        }

        // Goal para jugador 1
        if (this.puck.x > WIDTH - CONFIG.GOAL.WIDTH / 3 &&
            this.puck.y > goalY &&
            this.puck.y < goalY + CONFIG.GOAL.HEIGHT) {
            this.scores.player1++;
            this.updateScoreDisplay();

            if (this.scores.player1 >= CONFIG.WINNING_SCORE) {
                this.showGameOver('player1');
                return;
            }

            this.puck.reset(WIDTH / 2, HEIGHT / 2);
        }
    }

    gameLoop() {
        if (this.gameState !== 'playing') return;

        const { WIDTH, HEIGHT } = CONFIG.CANVAS;

        // Render
        Renderer.drawField(this.ctx, WIDTH, HEIGHT);
        Renderer.drawGoals(this.ctx, WIDTH, HEIGHT);

        // Update
        this.paddle1.update(this.keys, 'a', 'd', 'w', 's', WIDTH, HEIGHT);

        if (this.vsAI && this.aiPlayer) {
            this.aiPlayer.update(this.puck, WIDTH, HEIGHT);
        } else {
            this.paddle2.update(this.keys, 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', WIDTH, HEIGHT);
        }

        this.puck.update();
        PhysicsEngine.checkWallCollision(this.puck, WIDTH, HEIGHT);

        // Collisions
        if (PhysicsEngine.checkCircleCollision(this.puck, this.paddle1)) {
            PhysicsEngine.handlePaddleCollision(this.puck, this.paddle1);
        }
        if (PhysicsEngine.checkCircleCollision(this.puck, this.paddle2)) {
            PhysicsEngine.handlePaddleCollision(this.puck, this.paddle2);
        }

        // Check goals
        this.checkGoal();

        // Draw
        this.paddle1.draw(this.ctx);
        this.paddle2.draw(this.ctx);
        this.puck.draw(this.ctx);

        this.animationId = requestAnimationFrame(() => this.gameLoop());
    }
}

// ==================== INITIALIZE GAME ====================
document.addEventListener('DOMContentLoaded', () => {
    new GameManager();
});