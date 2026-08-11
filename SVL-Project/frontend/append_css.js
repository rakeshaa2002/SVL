const fs = require("fs");
const css = `
/* Advanced Aurora Animated Background */
.signin-aurora-fx {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: #020617; /* Base very dark */
  z-index: 1; /* Make sure it stays at bottom of the brand panel */
}

/* Glassmorphism subtle grid overlay for texture */
.signin-aurora-fx::after {
  content: "";
  position: absolute;
  inset: 0;
  background-image: 
    linear-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.03) 1px, transparent 1px);
  background-size: 40px 40px;
  background-position: 0 0, 0 0;
  z-index: 10;
  pointer-events: none;
}

.aurora-blob {
  position: absolute;
  border-radius: 50%;
  filter: blur(80px);
  opacity: 0.7;
  animation: auroraMove 15s cubic-bezier(0.4, 0, 0.2, 1) infinite alternate;
  z-index: 5;
}

.aurora-1 {
  width: 400px;
  height: 400px;
  background: #F26522; /* Primary SVL Orange */
  top: -10%;
  left: -10%;
  animation-duration: 20s;
}

.aurora-2 {
  width: 500px;
  height: 500px;
  background: #6366f1; /* Indigo */
  bottom: -20%;
  right: -10%;
  animation-delay: -5s;
  animation-duration: 25s;
}

.aurora-3 {
  width: 350px;
  height: 350px;
  background: #ec4899; /* Pink */
  top: 40%;
  left: 60%;
  animation-delay: -10s;
  animation-duration: 18s;
  transform: translate(-50%, -50%);
}

.aurora-4 {
  width: 600px;
  height: 600px;
  background: #8b5cf6; /* Violet */
  top: 50%;
  left: -20%;
  animation-delay: -15s;
  animation-duration: 22s;
  opacity: 0.5;
}

@keyframes auroraMove {
  0% {
    transform: translate(0, 0) scale(1) rotate(0deg);
  }
  33% {
    transform: translate(100px, 50px) scale(1.2) rotate(45deg);
  }
  66% {
    transform: translate(-50px, 120px) scale(0.8) rotate(90deg);
  }
  100% {
    transform: translate(80px, -60px) scale(1.1) rotate(180deg);
  }
}
`;
fs.appendFileSync("src/assets/css/LoginAuth.css", css);
console.log("New animation CSS appended.");
