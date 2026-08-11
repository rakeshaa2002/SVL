
const fs = require('fs');
let css = fs.readFileSync('src/assets/css/LoginAuth.css', 'utf8');

const idx = css.indexOf('/* Advanced Aurora Animated Background */');
if (idx !== -1) {
    css = css.substring(0, idx); 
}

const newCss = \
/* 3D High Contrast Moving Perspective Background */
.signin-3d-fx {
  position: absolute;
  inset: 0;
  background: #020617; /* Very dark slate, almost black */
  perspective: 800px; /* Strong 3D depth */
  overflow: hidden;
  z-index: 1; /* Must be at the base but above the brand panel background */
}

/* Fades the moving grid off into the 'horizon' distance */
.signin-3d-fx::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(to bottom, #020617 0%, transparent 35%, transparent 65%, #020617 100%);
  pointer-events: none;
  z-index: 3;
}

/* The Floor Grid */
.signin-3d-grid-floor {
  position: absolute;
  bottom: -40%;
  left: -50%;
  width: 200%;
  height: 150%;
  background-image: 
    linear-gradient(rgba(242, 101, 34, 0.8) 2px, transparent 2px),
    linear-gradient(90deg, rgba(242, 101, 34, 0.8) 2px, transparent 2px);
  background-size: 60px 60px;
  background-position: 0 0, 0 0;
  transform-origin: center top;
  animation: move3DFloor 3s linear infinite;
  z-index: 1;
}

/* The Ceiling Grid */
.signin-3d-grid-ceiling {
  position: absolute;
  top: -40%;
  left: -50%;
  width: 200%;
  height: 150%;
  background-image: 
    linear-gradient(rgba(100, 116, 139, 0.4) 2px, transparent 2px),
    linear-gradient(90deg, rgba(100, 116, 139, 0.4) 2px, transparent 2px);
  background-size: 60px 60px;
  background-position: 0 0, 0 0;
  transform-origin: center bottom;
  animation: move3DCeiling 3s linear infinite;
  z-index: 1;
}

@keyframes move3DFloor {
  from {
    transform: rotateX(75deg) translateY(0);
  }
  to {
    transform: rotateX(75deg) translateY(60px); /* Exactly background-size to loop seamlessly */
  }
}

@keyframes move3DCeiling {
  from {
    transform: rotateX(-75deg) translateY(0);
  }
  to {
    transform: rotateX(-75deg) translateY(-60px); /* Exactly background-size to loop seamlessly */
  }
}\;

fs.writeFileSync('src/assets/css/LoginAuth.css', css + newCss, 'utf8');
console.log('CSS Replaced Successfully');
\
