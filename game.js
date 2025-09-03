// 游戏常量
const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 600;
const TANK_SIZE = 40; // 增加坦克大小使其更明显
const BULLET_SIZE = 6;
const BULLET_SPEED = 8;
const ENEMY_TANK_SPEED = 1;
const PLAYER_TANK_SPEED = 3;
const ENEMY_SPAWN_INTERVAL = 3000;
const MAX_ENEMIES = 5;
const BRICK_SIZE = 20; // 砖块大小
const POWERUP_SIZE = 25; // 道具大小
const POWERUP_SPAWN_INTERVAL = 15000; // 道具生成间隔(ms)
const POWERUP_DURATION = 15000; // 道具效果持续时间(ms)

// 游戏状态
let gameState = {
    currentScreen: 'start',
    isPaused: false,
    isGameOver: false,
    mode: 'single', // 'single' or 'two'
    score: 0,
    enemiesLeft: 20,
    player1Lives: 3,
    player2Lives: 3,
    lastEnemySpawn: 0,
    keys: {
        // 玩家1控制
        ArrowUp: false,
        ArrowDown: false,
        ArrowLeft: false,
        ArrowRight: false,
        Space: false,
        // 玩家2控制
        KeyW: false,
        KeyS: false,
        KeyA: false,
        KeyD: false,
        Enter: false
    }
};

// 游戏对象
let gameObjects = {
    player1: null,
    player2: null,
    bullets: [],
    enemyBullets: [],
    enemies: [],
    walls: [],
    base: null,
    powerups: [],
    lastPowerupSpawn: 0
};

// DOM元素
const screens = {
    start: document.getElementById('start-screen'),
    instructions: document.getElementById('instructions-screen'),
    game: document.getElementById('game-screen'),
    pause: document.getElementById('pause-screen'),
    gameOver: document.getElementById('game-over-screen')
};

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

// 事件监听器
function setupEventListeners() {
    // 开始界面按钮
    document.getElementById('single-player').addEventListener('click', () => startGame('single'));
    document.getElementById('two-players').addEventListener('click', () => startGame('two'));
    document.getElementById('instructions').addEventListener('click', showInstructions);
    document.getElementById('back-to-menu').addEventListener('click', showStartScreen);
    
    // 游戏界面按钮
    document.getElementById('pause-button').addEventListener('click', togglePause);
    
    // 暂停界面按钮
    document.getElementById('resume-button').addEventListener('click', togglePause);
    document.getElementById('quit-to-menu').addEventListener('click', quitToMenu);
    
    // 游戏结束界面按钮
    document.getElementById('play-again').addEventListener('click', restartGame);
    document.getElementById('quit-game').addEventListener('click', quitGame);
    
    // 键盘控制
    window.addEventListener('keydown', (e) => {
        if (gameState.keys.hasOwnProperty(e.code)) {
            gameState.keys[e.code] = true;
            
            // 防止空格键和回车键滚动页面
            if (e.code === 'Space' || e.code === 'Enter') {
                e.preventDefault();
            }
        }
    });
    
    window.addEventListener('keyup', (e) => {
        if (gameState.keys.hasOwnProperty(e.code)) {
            gameState.keys[e.code] = false;
        }
    });
}

// 屏幕切换函数
function showScreen(screenName) {
    Object.values(screens).forEach(screen => screen.classList.add('hidden'));
    screens[screenName].classList.remove('hidden');
    gameState.currentScreen = screenName;
}

function showStartScreen() {
    showScreen('start');
}

function showInstructions() {
    showScreen('instructions');
}

function showGameScreen() {
    showScreen('game');
    document.getElementById('player2-lives').classList.toggle('hidden', gameState.mode === 'single');
}

function showPauseScreen() {
    showScreen('pause');
}

function showGameOverScreen() {
    document.getElementById('final-score').textContent = `最终分数: ${gameState.score}`;
    showScreen('gameOver');
}

// 游戏对象类
class Tank {
    constructor(x, y, color, isPlayer = false, isPlayer2 = false) {
        this.x = x;
        this.y = y;
        this.width = TANK_SIZE;
        this.height = TANK_SIZE;
        this.color = color;
        this.direction = 'up';
        this.speed = isPlayer ? PLAYER_TANK_SPEED : ENEMY_TANK_SPEED;
        this.isPlayer = isPlayer;
        this.isPlayer2 = isPlayer2;
        this.shootCooldown = 0;
        this.maxCooldown = 30; // 射击冷却时间
        // 坦克类型（用于不同的敌人外观）
        this.type = isPlayer ? 'player' : (isPlayer2 ? 'player2' : Math.floor(Math.random() * 3) + 1);
        
        // 道具效果相关属性
        this.isInvincible = false;
        this.doubleShot = false;
        this.rapidFire = false;
        this.powerupEndTime = 0;
        this.originalSpeed = this.speed;
        this.originalMaxCooldown = this.maxCooldown;
    }
    
    // 更新道具效果状态
    updatePowerups() {
        if (this.isPlayer && this.powerupEndTime > 0 && Date.now() > this.powerupEndTime) {
            // 道具效果结束，恢复原状
            this.isInvincible = false;
            this.doubleShot = false;
            this.rapidFire = false;
            this.speed = this.originalSpeed;
            this.maxCooldown = this.originalMaxCooldown;
            this.powerupEndTime = 0;
        }
    }
    
    // 应用道具效果
    applyPowerup(type) {
        // 设置道具持续时间
        this.powerupEndTime = Date.now() + POWERUP_DURATION;
        
        switch(type) {
            case 'invincible':
                this.isInvincible = true;
                break;
            case 'rapidFire':
                this.rapidFire = true;
                this.maxCooldown = Math.floor(this.originalMaxCooldown / 2);
                break;
            case 'doubleShot':
                this.doubleShot = true;
                break;
            case 'speed':
                this.speed = this.originalSpeed * 1.5;
                break;
        }
    }
    
    // 增强射击方法支持双发
    shoot(isEnemy = false) {
        if (!isEnemy && this.doubleShot) {
            // 双发模式，发射两发子弹
            // 主方向子弹
            this.shootSingle(isEnemy);
            
            // 次要方向子弹（稍微偏离主方向）
            const secondaryDirection = this.getSecondaryDirection();
            let bulletX, bulletY;
            
            // 根据坦克方向确定次要子弹初始位置
            switch(secondaryDirection) {
                case 'up':
                    bulletX = this.x + this.width / 2 - BULLET_SIZE / 2;
                    bulletY = this.y - BULLET_SIZE;
                    break;
                case 'down':
                    bulletX = this.x + this.width / 2 - BULLET_SIZE / 2;
                    bulletY = this.y + this.height;
                    break;
                case 'left':
                    bulletX = this.x - BULLET_SIZE;
                    bulletY = this.y + this.height / 2 - BULLET_SIZE / 2;
                    break;
                case 'right':
                    bulletX = this.x + this.width;
                    bulletY = this.y + this.height / 2 - BULLET_SIZE / 2;
                    break;
            }
            
            // 创建次要方向子弹
            const secondaryBullet = new Bullet(bulletX, bulletY, secondaryDirection, isEnemy);
            if (isEnemy) {
                gameObjects.enemyBullets.push(secondaryBullet);
            } else {
                gameObjects.bullets.push(secondaryBullet);
            }
        } else {
            // 普通射击
            this.shootSingle(isEnemy);
        }
    }
    
    // 单发射击方法
    shootSingle(isEnemy = false) {
        let bulletX, bulletY;
        
        // 根据坦克方向确定子弹初始位置
        switch(this.direction) {
            case 'up':
                bulletX = this.x + this.width / 2 - BULLET_SIZE / 2;
                bulletY = this.y - BULLET_SIZE;
                break;
            case 'down':
                bulletX = this.x + this.width / 2 - BULLET_SIZE / 2;
                bulletY = this.y + this.height;
                break;
            case 'left':
                bulletX = this.x - BULLET_SIZE;
                bulletY = this.y + this.height / 2 - BULLET_SIZE / 2;
                break;
            case 'right':
                bulletX = this.x + this.width;
                bulletY = this.y + this.height / 2 - BULLET_SIZE / 2;
                break;
        }
        
        // 创建子弹
        const bullet = new Bullet(bulletX, bulletY, this.direction, isEnemy);
        if (isEnemy) {
            gameObjects.enemyBullets.push(bullet);
        } else {
            gameObjects.bullets.push(bullet);
        }
        
        // 设置射击冷却
        this.shootCooldown = this.maxCooldown;
    }
    
    // 获取次要发射方向（用于双发模式）
    getSecondaryDirection() {
        // 双发模式下，次要方向略微偏向左右或上下
        const directions = ['up', 'down', 'left', 'right'];
        const mainIndex = directions.indexOf(this.direction);
        
        // 根据主方向选择次要方向
        if (this.direction === 'up' || this.direction === 'down') {
            // 上下方向时，次要方向为左右
            return Math.random() > 0.5 ? 'left' : 'right';
        } else {
            // 左右方向时，次要方向为上下
            return Math.random() > 0.5 ? 'up' : 'down';
        }
    }
    
    // 更新draw方法以显示无敌状态
    draw() {
        // 如果处于无敌状态，添加闪烁效果
        if (this.isPlayer && this.isInvincible && Math.floor(Date.now() / 100) % 2 === 0) {
            return; // 无敌状态闪烁
        }
        
        // 经典坦克样式绘制
        ctx.fillStyle = this.color;
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1;
        
        // 坦克底盘 - 经典方形设计
        const baseSize = this.width * 0.8;
        const baseX = this.x + (this.width - baseSize) / 2;
        const baseY = this.y + (this.height - baseSize) / 2;
        
        ctx.fillRect(baseX, baseY, baseSize, baseSize);
        ctx.strokeRect(baseX, baseY, baseSize, baseSize);
        
        // 坦克履带（经典设计）
        ctx.fillStyle = '#333333';
        ctx.fillRect(baseX - 5, baseY + 5, 5, baseSize - 10);
        ctx.fillRect(baseX + baseSize, baseY + 5, 5, baseSize - 10);
        
        // 坦克炮塔
        const turretSize = baseSize * 0.6;
        const turretX = this.x + this.width / 2;
        const turretY = this.y + this.height / 2;
        
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(turretX, turretY, turretSize / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        
        // 炮管 - 经典设计
        ctx.fillStyle = '#000000';
        ctx.lineWidth = 3;
        const barrelLength = baseSize * 0.5;
        
        switch(this.direction) {
            case 'up':
                ctx.fillRect(turretX - 1, this.y - barrelLength + 5, 2, barrelLength);
                break;
            case 'down':
                ctx.fillRect(turretX - 1, this.y + this.height - 5, 2, barrelLength);
                break;
            case 'left':
                ctx.fillRect(this.x - barrelLength + 5, turretY - 1, barrelLength, 2);
                break;
            case 'right':
                ctx.fillRect(this.x + this.width - 5, turretY - 1, barrelLength, 2);
                break;
        }
        
        // 根据坦克类型添加不同特征
        if (this.isPlayer) {
            // 玩家坦克特征
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(baseX + 5, baseY + 5, 5, 5);
            ctx.fillRect(baseX + baseSize - 10, baseY + 5, 5, 5);
            ctx.fillRect(baseX + 5, baseY + baseSize - 10, 5, 5);
            ctx.fillRect(baseX + baseSize - 10, baseY + baseSize - 10, 5, 5);
        } else if (this.isPlayer2) {
            // 玩家2坦克特征
            ctx.fillStyle = '#00ffff';
            ctx.beginPath();
            ctx.arc(turretX, turretY, 4, 0, Math.PI * 2);
            ctx.fill();
        } else {
            // 敌人坦克特征
            switch(this.type) {
                case 1:
                    // 红色普通坦克
                    ctx.fillStyle = '#ff0000';
                    ctx.fillRect(baseX + 7, baseY + 7, 3, 3);
                    ctx.fillRect(baseX + baseSize - 10, baseY + 7, 3, 3);
                    break;
                case 2:
                    // 橙色快速坦克
                    ctx.fillStyle = '#ff8c00';
                    ctx.fillRect(baseX + 6, baseY + 6, 4, 2);
                    ctx.fillRect(baseX + baseSize - 10, baseY + 6, 4, 2);
                    break;
                case 3:
                    // 黄色装甲坦克
                    ctx.fillStyle = '#ffff00';
                    ctx.fillRect(baseX + 5, baseY + baseSize - 12, baseSize - 10, 4);
                    break;
            }
        }
        
        // 显示道具效果
        if (this.isPlayer) {
            // 快速射击效果
            if (this.rapidFire) {
                ctx.fillStyle = '#ff0000';
                ctx.beginPath();
                ctx.arc(turretX, turretY, 2, 0, Math.PI * 2);
                ctx.fill();
            }
            
            // 双发效果
            if (this.doubleShot) {
                ctx.fillStyle = '#00ffff';
                ctx.fillRect(turretX - 2, turretY - 2, 4, 4);
            }
        }
    }
    
    // 更新update方法以包含道具效果更新
    update() {
        // 玩家坦克控制
        if (this.isPlayer) {
            this.handlePlayerInput();
            this.updatePowerups(); // 更新道具效果
        } else if (this.isPlayer2) {
            this.handlePlayer2Input();
        } else {
            // 敌人AI
            this.handleEnemyAI();
        }
        
        // 移动坦克
        this.move();
        
        // 减少射击冷却
        if (this.shootCooldown > 0) {
            this.shootCooldown--;
        }
    }
    
    handlePlayerInput() {
        if (gameState.keys.ArrowUp) {
            this.direction = 'up';
        } else if (gameState.keys.ArrowDown) {
            this.direction = 'down';
        } else if (gameState.keys.ArrowLeft) {
            this.direction = 'left';
        } else if (gameState.keys.ArrowRight) {
            this.direction = 'right';
        }
        
        // 射击
        if (gameState.keys.Space && this.shootCooldown === 0) {
            this.shoot();
        }
    }
    
    handlePlayer2Input() {
        if (gameState.keys.KeyW) {
            this.direction = 'up';
        } else if (gameState.keys.KeyS) {
            this.direction = 'down';
        } else if (gameState.keys.KeyA) {
            this.direction = 'left';
        } else if (gameState.keys.KeyD) {
            this.direction = 'right';
        }
        
        // 射击
        if (gameState.keys.Enter && this.shootCooldown === 0) {
            this.shoot();
        }
    }
    
    handleEnemyAI() {
        // 简单的随机移动AI
        if (Math.random() < 0.02) {
            const directions = ['up', 'down', 'left', 'right'];
            this.direction = directions[Math.floor(Math.random() * directions.length)];
        }
        
        // 随机射击
        if (Math.random() < 0.01 && this.shootCooldown === 0) {
            this.shoot(true);
        }
    }
    
    move() {
        let newX = this.x;
        let newY = this.y;
        
        switch(this.direction) {
            case 'up':
                newY -= this.speed;
                break;
            case 'down':
                newY += this.speed;
                break;
            case 'left':
                newX -= this.speed;
                break;
            case 'right':
                newX += this.speed;
                break;
        }
        
        // 边界检查
        if (newX >= 0 && newX <= CANVAS_WIDTH - this.width &&
            newY >= 0 && newY <= CANVAS_HEIGHT - this.height) {
            
            // 墙壁碰撞检查
            let canMove = true;
            for (const wall of gameObjects.walls) {
                if (this.checkCollision(newX, newY, wall)) {
                    canMove = false;
                    break;
                }
            }
            
            // 基地碰撞检查
            if (gameObjects.base && this.checkCollision(newX, newY, gameObjects.base)) {
                canMove = false;
            }
            
            // 玩家坦克之间的碰撞检查
            if (gameState.mode === 'two' && gameObjects.player1 && gameObjects.player2) {
                if ((this.isPlayer && this.checkCollision(newX, newY, gameObjects.player2)) ||
                    (this.isPlayer2 && this.checkCollision(newX, newY, gameObjects.player1))) {
                    canMove = false;
                }
            }
            
            if (canMove) {
                this.x = newX;
                this.y = newY;
            }
        }
    }
    
    shoot(isEnemy = false) {
        let bulletX, bulletY;
        
        // 根据坦克方向确定子弹初始位置
        switch(this.direction) {
            case 'up':
                bulletX = this.x + this.width / 2 - BULLET_SIZE / 2;
                bulletY = this.y - BULLET_SIZE;
                break;
            case 'down':
                bulletX = this.x + this.width / 2 - BULLET_SIZE / 2;
                bulletY = this.y + this.height;
                break;
            case 'left':
                bulletX = this.x - BULLET_SIZE;
                bulletY = this.y + this.height / 2 - BULLET_SIZE / 2;
                break;
            case 'right':
                bulletX = this.x + this.width;
                bulletY = this.y + this.height / 2 - BULLET_SIZE / 2;
                break;
        }
        
        // 创建子弹
        const bullet = new Bullet(bulletX, bulletY, this.direction, isEnemy);
        if (isEnemy) {
            gameObjects.enemyBullets.push(bullet);
        } else {
            gameObjects.bullets.push(bullet);
        }
        
        // 设置射击冷却
        this.shootCooldown = this.maxCooldown;
    }
    
    checkCollision(x, y, object) {
        return x < object.x + object.width &&
               x + this.width > object.x &&
               y < object.y + object.height &&
               y + this.height > object.y;
    }
}

class Bullet {
    constructor(x, y, direction, isEnemy = false) {
        this.x = x;
        this.y = y;
        this.width = BULLET_SIZE;
        this.height = BULLET_SIZE;
        this.direction = direction;
        this.speed = BULLET_SPEED;
        this.isEnemy = isEnemy;
        this.color = isEnemy ? '#ff0000' : '#00ff00';
    }
    
    draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x + this.width / 2, this.y + this.height / 2, this.width / 2, 0, Math.PI * 2);
        ctx.fill();
        
        // 子弹发光效果
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();
    }
    
    update() {
        // 移动子弹
        switch(this.direction) {
            case 'up':
                this.y -= this.speed;
                break;
            case 'down':
                this.y += this.speed;
                break;
            case 'left':
                this.x -= this.speed;
                break;
            case 'right':
                this.x += this.speed;
                break;
        }
    }
    
    // 检查子弹是否超出边界
    isOutOfBounds() {
        return this.x < 0 || this.x > CANVAS_WIDTH || this.y < 0 || this.y > CANVAS_HEIGHT;
    }
    
    // 检查子弹碰撞
    checkCollision(object) {
        return this.x < object.x + object.width &&
               this.x + this.width > object.x &&
               this.y < object.y + object.height &&
               this.y + this.height > object.y;
    }
}

class Wall {
    constructor(x, y, width, height, isDestructible = true) {
        this.x = x;
        this.y = y;
        this.width = width;
        this.height = height;
        this.isDestructible = isDestructible;
        this.color = isDestructible ? '#8B4513' : '#696969';
        this.brickColors = ['#A0522D', '#CD853F', '#DEB887', '#F5DEB3']; // 砖块颜色变化
    }
    
    draw() {
        if (this.isDestructible) {
            // 绘制砖块效果
            const rows = Math.ceil(this.height / BRICK_SIZE);
            const cols = Math.ceil(this.width / BRICK_SIZE);
            
            for (let i = 0; i < rows; i++) {
                for (let j = 0; j < cols; j++) {
                    const brickX = this.x + j * BRICK_SIZE;
                    const brickY = this.y + i * BRICK_SIZE;
                    const brickWidth = Math.min(BRICK_SIZE, this.width - j * BRICK_SIZE);
                    const brickHeight = Math.min(BRICK_SIZE, this.height - i * BRICK_SIZE);
                    
                    // 选择砖块颜色（随机但有规律）
                    const colorIndex = (i + j) % this.brickColors.length;
                    ctx.fillStyle = this.brickColors[colorIndex];
                    ctx.fillRect(brickX, brickY, brickWidth, brickHeight);
                    
                    // 砖块边框
                    ctx.strokeStyle = '#000000';
                    ctx.lineWidth = 1;
                    ctx.strokeRect(brickX, brickY, brickWidth, brickHeight);
                }
            }
        } else {
            // 绘制钢铁墙壁
            ctx.fillStyle = this.color;
            ctx.fillRect(this.x, this.y, this.width, this.height);
            
            // 钢铁纹理
            ctx.strokeStyle = '#444444';
            ctx.lineWidth = 1;
            
            // 水平线条
            for (let y = this.y; y <= this.y + this.height; y += 10) {
                ctx.beginPath();
                ctx.moveTo(this.x, y);
                ctx.lineTo(this.x + this.width, y);
                ctx.stroke();
            }
            
            // 垂直线条
            for (let x = this.x; x <= this.x + this.width; x += 10) {
                ctx.beginPath();
                ctx.moveTo(x, this.y);
                ctx.lineTo(x, this.y + this.height);
                ctx.stroke();
            }
        }
    }
}

class Base {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.width = 50;
        this.height = 50;
        this.color = '#ffcc00';
    }
    
    draw() {
        // 绘制基地建筑效果
        // 底层
        ctx.fillStyle = '#8B4513';
        ctx.fillRect(this.x, this.y + 20, this.width, 30);
        
        // 上层
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x + 5, this.y, this.width - 10, 25);
        
        // 基地标志
        ctx.fillStyle = '#ff0000';
        ctx.font = 'bold 18px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('基地', this.x + this.width / 2, this.y + this.height / 2 + 8);
        
        // 基地边框
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.strokeRect(this.x, this.y, this.width, this.height);
    }
}

// 道具类
class Powerup {
    constructor(x, y, type) {
        this.x = x;
        this.y = y;
        this.width = POWERUP_SIZE;
        this.height = POWERUP_SIZE;
        this.type = type; // 'life', 'invincible', 'rapidFire', 'doubleShot'
        this.bounceCounter = 0;
        this.bounceSpeed = 1;
        this.bounceDirection = 1;
        
        // 设置不同类型道具的颜色和图标
        switch(type) {
            case 'life':
                this.color = '#00ff00';
                this.icon = '❤️';
                break;
            case 'invincible':
                this.color = '#ffff00';
                this.icon = '⭐';
                break;
            case 'rapidFire':
                this.color = '#ff0000';
                this.icon = '⚡';
                break;
            case 'doubleShot':
                this.color = '#00ffff';
                this.icon = '🔫';
                break;
            case 'speed':
                this.color = '#ff00ff';
                this.icon = '💨';
                break;
        }
    }
    
    draw() {
        // 绘制道具底座
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x + this.width / 2, this.y + this.height / 2, this.width / 2 - 2, 0, Math.PI * 2);
        ctx.fill();
        
        // 发光效果
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        
        // 绘制图标
        ctx.fillStyle = '#ffffff';
        ctx.font = '16px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(this.icon, this.x + this.width / 2, this.y + this.height / 2);
        
        // 闪烁效果
        if (Math.floor(Date.now() / 200) % 2 === 0) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
            ctx.beginPath();
            ctx.arc(this.x + this.width / 2, this.y + this.height / 2, this.width / 2, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    
    update() {
        // 上下弹跳效果
        this.y += this.bounceSpeed * this.bounceDirection;
        this.bounceCounter++;
        
        if (this.bounceCounter >= 30) {
            this.bounceDirection *= -1;
            this.bounceCounter = 0;
        }
    }
    
    // 检查与玩家的碰撞
    checkCollision(tank) {
        return this.x < tank.x + tank.width &&
               this.x + this.width > tank.x &&
               this.y < tank.y + tank.height &&
               this.y + this.height > tank.y;
    }
}

// 游戏初始化
function initGame() {
    // 创建玩家坦克 - 初始位置在左下方
    gameObjects.player1 = new Tank(30, CANVAS_HEIGHT - TANK_SIZE - 10, '#0000ff', true);
    
    // 确保单人游戏模式下只有一辆坦克
    if (gameState.mode === 'two') {
        gameObjects.player2 = new Tank(CANVAS_WIDTH / 4 - TANK_SIZE / 2, CANVAS_HEIGHT - TANK_SIZE - 10, '#ff00ff', false, true);
    } else {
        gameObjects.player2 = null;
    }
    
    // 创建基地
    gameObjects.base = new Base(CANVAS_WIDTH / 2 - 25, CANVAS_HEIGHT - 70);
    
    // 创建墙壁
    createWalls();
    
    // 重置其他游戏对象
    gameObjects.bullets = [];
    gameObjects.enemyBullets = [];
    gameObjects.enemies = [];
    gameObjects.powerups = [];
    
    // 重置游戏状态
    gameState.isPaused = false;
    gameState.isGameOver = false;
    gameState.score = 0;
    gameState.enemiesLeft = 20;
    gameState.player1Lives = 3;
    gameState.player2Lives = 3;
    gameState.lastEnemySpawn = Date.now();
    gameObjects.lastPowerupSpawn = Date.now();
    
    // 更新UI显示
    updateGameInfo();
}

// 创建游戏地图墙壁（经典坦克大战地图设计）
function createWalls() {
    gameObjects.walls = [];
    
    // 边缘墙壁（不可破坏）
    // 上边缘
    gameObjects.walls.push(new Wall(0, 0, CANVAS_WIDTH, 10, false));
    // 左边缘
    gameObjects.walls.push(new Wall(0, 0, 10, CANVAS_HEIGHT, false));
    // 右边缘
    gameObjects.walls.push(new Wall(CANVAS_WIDTH - 10, 0, 10, CANVAS_HEIGHT, false));
    
    // 经典坦克大战地图布局
    
    // 顶部防护墙（经典的U形保护）
    const topWallY = 80;
    gameObjects.walls.push(new Wall(100, topWallY, 600, BRICK_SIZE));
    gameObjects.walls.push(new Wall(100, topWallY, BRICK_SIZE, BRICK_SIZE * 3));
    gameObjects.walls.push(new Wall(690, topWallY, BRICK_SIZE, BRICK_SIZE * 3));
    
    // 四个角落的钢铁方块（不可破坏）
    gameObjects.walls.push(new Wall(20, 20, BRICK_SIZE * 2, BRICK_SIZE * 2, false));
    gameObjects.walls.push(new Wall(CANVAS_WIDTH - 60, 20, BRICK_SIZE * 2, BRICK_SIZE * 2, false));
    gameObjects.walls.push(new Wall(20, CANVAS_HEIGHT - 60, BRICK_SIZE * 2, BRICK_SIZE * 2, false));
    gameObjects.walls.push(new Wall(CANVAS_WIDTH - 60, CANVAS_HEIGHT - 60, BRICK_SIZE * 2, BRICK_SIZE * 2, false));
    
    // 基地周围的防护墙（经典设计）
    const baseX = CANVAS_WIDTH / 2 - 25;
    const baseY = CANVAS_HEIGHT - 70;
    
    // 基地上方防护墙
    gameObjects.walls.push(new Wall(baseX - 30, baseY - 40, 110, BRICK_SIZE * 2));
    
    // 基地左右两侧防护墙（钢铁材质）
    gameObjects.walls.push(new Wall(baseX - 30, baseY - 20, BRICK_SIZE, BRICK_SIZE * 3, false));
    gameObjects.walls.push(new Wall(baseX + 70, baseY - 20, BRICK_SIZE, BRICK_SIZE * 3, false));
    
    // 中间区域的障碍物设计
    // 横向墙壁行
    const rowCount = 5;
    const rowSpacing = 60;
    
    for (let i = 0; i < rowCount; i++) {
        const rowY = 150 + i * rowSpacing;
        
        // 每行有不同的墙壁模式
        switch(i % 3) {
            case 0:
                // 完全横向墙壁
                for (let j = 0; j < 8; j++) {
                    gameObjects.walls.push(new Wall(120 + j * 70, rowY, BRICK_SIZE * 3, BRICK_SIZE));
                }
                break;
            case 1:
                // 间隔墙壁
                for (let j = 0; j < 4; j++) {
                    gameObjects.walls.push(new Wall(120 + j * 140, rowY, BRICK_SIZE * 5, BRICK_SIZE));
                }
                break;
            case 2:
                // 垂直墙壁
                for (let j = 0; j < 10; j++) {
                    gameObjects.walls.push(new Wall(120 + j * 55, rowY, BRICK_SIZE, BRICK_SIZE * 3));
                }
                break;
        }
    }
    
    // 随机的钢铁障碍物（不可破坏）
    const steelCount = 8;
    for (let i = 0; i < steelCount; i++) {
        const x = Math.random() * (CANVAS_WIDTH - 150) + 75;
        const y = Math.random() * (CANVAS_HEIGHT / 2) + 50;
        
        // 确保不会挡住基地区域
        if (x + BRICK_SIZE * 2 < baseX - 50 || x > baseX + gameObjects.base.width + 50 ||
            y + BRICK_SIZE * 2 < baseY - 50 || y > baseY + gameObjects.base.height + 50) {
            gameObjects.walls.push(new Wall(x, y, BRICK_SIZE * 2, BRICK_SIZE * 2, false));
        }
    }
    
    // 添加水域效果（不可通过的区域）
    const waterCount = 3;
    const waterPositions = [
        {x: 150, y: 220, width: 180, height: 20},
        {x: 470, y: 340, width: 180, height: 20},
        {x: 250, y: 460, width: 300, height: 20}
    ];
    
    for (let i = 0; i < waterCount; i++) {
        const pos = waterPositions[i];
        // 添加水域对象（使用特殊的绘制方法）
        const waterWall = new Wall(pos.x, pos.y, pos.width, pos.height);
        waterWall.isWater = true;
        waterWall.draw = function() {
            // 绘制水域特效
            ctx.fillStyle = '#0000ff';
            ctx.fillRect(this.x, this.y, this.width, this.height);
            
            // 波浪效果
            ctx.strokeStyle = '#0099ff';
            ctx.lineWidth = 1;
            for (let y = this.y; y < this.y + this.height; y += 5) {
                ctx.beginPath();
                for (let x = this.x; x < this.x + this.width; x += 10) {
                    if (x === this.x) {
                        ctx.moveTo(x, y + Math.sin(x * 0.1 + Date.now() * 0.001) * 2);
                    } else {
                        ctx.lineTo(x, y + Math.sin(x * 0.1 + Date.now() * 0.001) * 2);
                    }
                }
                ctx.stroke();
            }
        };
        gameObjects.walls.push(waterWall);
    }
}

// 生成敌人坦克
function spawnEnemy() {
    const now = Date.now();
    if (now - gameState.lastEnemySpawn > ENEMY_SPAWN_INTERVAL &&
        gameObjects.enemies.length < MAX_ENEMIES && gameState.enemiesLeft > 0) {
        
        // 在屏幕顶部随机位置生成敌人
        const x = Math.random() * (CANVAS_WIDTH - 100) + 50;
        const colors = ['#ff0000', '#ff8c00', '#ffd700'];
        const color = colors[Math.floor(Math.random() * colors.length)];
        
        const enemy = new Tank(x, 20, color);
        gameObjects.enemies.push(enemy);
        
        gameState.lastEnemySpawn = now;
        gameState.enemiesLeft--;
        updateGameInfo();
    }
}

// 生成道具
function spawnPowerup() {
    const now = Date.now();
    if (now - gameObjects.lastPowerupSpawn > POWERUP_SPAWN_INTERVAL && gameObjects.powerups.length < 3) {
        // 随机生成道具位置
        let x, y, validPosition;
        let attempts = 0;
        const maxAttempts = 10;
        
        // 确保道具生成在有效的位置（不与墙壁、基地等重叠）
        do {
            validPosition = true;
            x = Math.random() * (CANVAS_WIDTH - POWERUP_SIZE * 2) + POWERUP_SIZE;
            y = Math.random() * (CANVAS_HEIGHT - POWERUP_SIZE * 2) + POWERUP_SIZE;
            
            // 检查与墙壁的碰撞
            for (const wall of gameObjects.walls) {
                if (x < wall.x + wall.width &&
                    x + POWERUP_SIZE > wall.x &&
                    y < wall.y + wall.height &&
                    y + POWERUP_SIZE > wall.y) {
                    validPosition = false;
                    break;
                }
            }
            
            // 检查与基地的碰撞
            if (gameObjects.base && validPosition) {
                if (x < gameObjects.base.x + gameObjects.base.width + 30 &&
                    x + POWERUP_SIZE > gameObjects.base.x - 30 &&
                    y < gameObjects.base.y + gameObjects.base.height + 30 &&
                    y + POWERUP_SIZE > gameObjects.base.y - 30) {
                    validPosition = false;
                }
            }
            
            // 检查与玩家坦克的碰撞
            if (gameObjects.player1 && validPosition) {
                if (x < gameObjects.player1.x + gameObjects.player1.width &&
                    x + POWERUP_SIZE > gameObjects.player1.x &&
                    y < gameObjects.player1.y + gameObjects.player1.height &&
                    y + POWERUP_SIZE > gameObjects.player1.y) {
                    validPosition = false;
                }
            }
            
            // 检查与敌人坦克的碰撞
            if (validPosition) {
                for (const enemy of gameObjects.enemies) {
                    if (x < enemy.x + enemy.width &&
                        x + POWERUP_SIZE > enemy.x &&
                        y < enemy.y + enemy.height &&
                        y + POWERUP_SIZE > enemy.y) {
                        validPosition = false;
                        break;
                    }
                }
            }
            
            attempts++;
        } while (!validPosition && attempts < maxAttempts);
        
        // 如果找到了有效位置，则生成道具
        if (validPosition) {
            // 随机选择道具类型
            const powerupTypes = ['life', 'invincible', 'rapidFire', 'doubleShot', 'speed'];
            const randomType = powerupTypes[Math.floor(Math.random() * powerupTypes.length)];
            
            const powerup = new Powerup(x, y, randomType);
            gameObjects.powerups.push(powerup);
            gameObjects.lastPowerupSpawn = now;
        }
    }
}

// 更新游戏信息显示
function updateGameInfo() {
    document.getElementById('player1-lives').textContent = `玩家1: ${gameState.player1Lives}条命`;
    document.getElementById('player2-lives').textContent = `玩家2: ${gameState.player2Lives}条命`;
    document.getElementById('score').textContent = `分数: ${gameState.score}`;
    document.getElementById('enemies-left').textContent = `敌人剩余: ${gameState.enemiesLeft}`;
}

// 检查碰撞
function checkCollisions() {
    // 检查玩家子弹与敌人、墙壁的碰撞
    for (let i = gameObjects.bullets.length - 1; i >= 0; i--) {
        const bullet = gameObjects.bullets[i];
        
        // 检查与敌人的碰撞
        for (let j = gameObjects.enemies.length - 1; j >= 0; j--) {
            const enemy = gameObjects.enemies[j];
            if (bullet.checkCollision(enemy)) {
                // 移除子弹和敌人
                gameObjects.bullets.splice(i, 1);
                gameObjects.enemies.splice(j, 1);
                
                // 增加分数
                gameState.score += 100;
                updateGameInfo();
                
                // 检查是否胜利
                if (gameState.enemiesLeft === 0 && gameObjects.enemies.length === 0) {
                    endGame(true);
                }
                break;
            }
        }
        
        // 检查与墙壁的碰撞
        for (let j = gameObjects.walls.length - 1; j >= 0; j--) {
            const wall = gameObjects.walls[j];
            if (bullet.checkCollision(wall)) {
                gameObjects.bullets.splice(i, 1);
                
                // 如果墙壁可破坏，则移除墙壁
                if (wall.isDestructible) {
                    gameObjects.walls.splice(j, 1);
                }
                break;
            }
        }
    }
    
    // 检查敌人子弹与玩家、基地、墙壁的碰撞
    for (let i = gameObjects.enemyBullets.length - 1; i >= 0; i--) {
        const bullet = gameObjects.enemyBullets[i];
        
        // 检查与玩家1的碰撞
        if (gameObjects.player1 && bullet.checkCollision(gameObjects.player1)) {
            // 如果玩家1处于无敌状态，则不扣除生命值
            if (gameObjects.player1.isInvincible) {
                gameObjects.enemyBullets.splice(i, 1);
                break;
            }
            
            gameObjects.enemyBullets.splice(i, 1);
            gameState.player1Lives--;
            updateGameInfo();
            
            // 重置玩家位置到左下方
            gameObjects.player1.x = 30;
            gameObjects.player1.y = CANVAS_HEIGHT - TANK_SIZE - 10;
            
            // 检查游戏是否结束
            if (gameState.player1Lives <= 0 && (gameState.mode === 'single' || gameState.player2Lives <= 0)) {
                endGame(false);
            }
            break;
        }
        
        // 检查与玩家2的碰撞
        if (gameState.mode === 'two' && gameObjects.player2 && bullet.checkCollision(gameObjects.player2)) {
            // 如果玩家2处于无敌状态，则不扣除生命值
            if (gameObjects.player2.isInvincible) {
                gameObjects.enemyBullets.splice(i, 1);
                break;
            }
            
            gameObjects.enemyBullets.splice(i, 1);
            gameState.player2Lives--;
            updateGameInfo();
            
            // 重置玩家位置
            gameObjects.player2.x = CANVAS_WIDTH / 4 - TANK_SIZE / 2;
            gameObjects.player2.y = CANVAS_HEIGHT - TANK_SIZE - 10;
            
            // 检查游戏是否结束
            if (gameState.player2Lives <= 0 && gameState.player1Lives <= 0) {
                endGame(false);
            }
            break;
        }
        
        // 检查与基地的碰撞
        if (gameObjects.base && bullet.checkCollision(gameObjects.base)) {
            gameObjects.enemyBullets.splice(i, 1);
            endGame(false);
            break;
        }
        
        // 检查与墙壁的碰撞
        for (let j = gameObjects.walls.length - 1; j >= 0; j--) {
            const wall = gameObjects.walls[j];
            if (bullet.checkCollision(wall)) {
                gameObjects.enemyBullets.splice(i, 1);
                
                // 如果墙壁可破坏，则移除墙壁
                if (wall.isDestructible) {
                    gameObjects.walls.splice(j, 1);
                }
                break;
            }
        }
    }
    
    // 检查玩家与道具的碰撞
    for (let i = gameObjects.powerups.length - 1; i >= 0; i--) {
        const powerup = gameObjects.powerups[i];
        
        // 检查玩家1与道具的碰撞
        if (gameObjects.player1 && powerup.checkCollision(gameObjects.player1)) {
            // 应用道具效果
            if (powerup.type === 'life') {
                gameState.player1Lives = Math.min(gameState.player1Lives + 1, 5);
                updateGameInfo();
            } else {
                gameObjects.player1.applyPowerup(powerup.type);
            }
            
            // 移除道具
            gameObjects.powerups.splice(i, 1);
        }
        
        // 检查玩家2与道具的碰撞（双人模式）
        else if (gameState.mode === 'two' && gameObjects.player2 && powerup.checkCollision(gameObjects.player2)) {
            // 应用道具效果
            if (powerup.type === 'life') {
                gameState.player2Lives = Math.min(gameState.player2Lives + 1, 5);
                updateGameInfo();
            } else {
                gameObjects.player2.applyPowerup(powerup.type);
            }
            
            // 移除道具
            gameObjects.powerups.splice(i, 1);
        }
    }
    
    // 检查敌人与基地的碰撞
    if (gameObjects.base) {
        for (const enemy of gameObjects.enemies) {
            if (enemy.checkCollision(enemy.x, enemy.y, gameObjects.base)) {
                endGame(false);
                break;
            }
        }
    }
}

// 游戏主循环
function gameLoop() {
    if (gameState.isPaused || gameState.isGameOver) {
        return;
    }
    
    // 清空画布
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    
    // 绘制背景网格
    drawBackground();
    
    // 生成敌人
    spawnEnemy();
    
    // 生成道具
    spawnPowerup();
    
    // 更新和绘制墙壁
    for (const wall of gameObjects.walls) {
        wall.draw();
    }
    
    // 更新和绘制基地
    if (gameObjects.base) {
        gameObjects.base.draw();
    }
    
    // 更新和绘制玩家1
    if (gameObjects.player1) {
        gameObjects.player1.update();
        gameObjects.player1.draw();
    }
    
    // 更新和绘制玩家2（双人模式）
    if (gameState.mode === 'two' && gameObjects.player2) {
        gameObjects.player2.update();
        gameObjects.player2.draw();
    }
    
    // 更新和绘制敌人
    for (const enemy of gameObjects.enemies) {
        enemy.update();
        enemy.draw();
    }
    
    // 更新和绘制玩家子弹
    for (let i = gameObjects.bullets.length - 1; i >= 0; i--) {
        const bullet = gameObjects.bullets[i];
        bullet.update();
        bullet.draw();
        
        // 移除超出边界的子弹
        if (bullet.isOutOfBounds()) {
            gameObjects.bullets.splice(i, 1);
        }
    }
    
    // 更新和绘制敌人子弹
    for (let i = gameObjects.enemyBullets.length - 1; i >= 0; i--) {
        const bullet = gameObjects.enemyBullets[i];
        bullet.update();
        bullet.draw();
        
        // 移除超出边界的子弹
        if (bullet.isOutOfBounds()) {
            gameObjects.enemyBullets.splice(i, 1);
        }
    }
    
    // 更新和绘制道具
    for (let i = gameObjects.powerups.length - 1; i >= 0; i--) {
        const powerup = gameObjects.powerups[i];
        powerup.update();
        powerup.draw();
        
        // 道具停留时间过长则消失（可选）
        if (Date.now() - gameObjects.lastPowerupSpawn > 20000 && 
            gameObjects.powerups.indexOf(powerup) === 0) {
            gameObjects.powerups.splice(i, 1);
        }
    }
    
    // 检查碰撞
    checkCollisions();
    
    // 继续游戏循环
    requestAnimationFrame(gameLoop);
}

// 绘制背景网格
function drawBackground() {
    ctx.strokeStyle = '#333333';
    ctx.lineWidth = 0.5;
    
    // 绘制网格线
    const gridSize = 20;
    for (let x = 0; x <= CANVAS_WIDTH; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, CANVAS_HEIGHT);
        ctx.stroke();
    }
    
    for (let y = 0; y <= CANVAS_HEIGHT; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(CANVAS_WIDTH, y);
        ctx.stroke();
    }
}

// 游戏控制函数
function startGame(mode) {
    gameState.mode = mode;
    showGameScreen();
    initGame();
    gameLoop();
}

function togglePause() {
    gameState.isPaused = !gameState.isPaused;
    
    if (gameState.isPaused) {
        showPauseScreen();
    } else {
        showGameScreen();
        gameLoop();
    }
}

function quitToMenu() {
    gameState.isPaused = false;
    gameState.isGameOver = true;
    showStartScreen();
}

function restartGame() {
    showGameScreen();
    initGame();
    gameLoop();
}

function quitGame() {
    showStartScreen();
}

function endGame(isVictory) {
    gameState.isGameOver = true;
    document.getElementById('game-over-message').textContent = isVictory ? '恭喜你赢了！' : '游戏结束！';
    showGameOverScreen();
}

// 初始化游戏
function init() {
    setupEventListeners();
    showStartScreen();
}

// 启动游戏
window.addEventListener('load', init);