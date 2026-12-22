<script setup lang="ts">
defineProps<{ name: string; color: string; turning: boolean }>();
</script>

<template>
  <svg viewBox="0 0 520 300" role="img" :aria-label="`Cassette: ${name}`" :class="{ turning }">
    <rect x="6" y="6" width="508" height="288" rx="22" fill="#3a2420" />
    <rect x="34" y="26" width="452" height="202" rx="12" fill="#fdeed3" />
    <rect x="34" y="92" width="452" height="136" :fill="color" />
    <path d="M34 104h452" stroke="#fdeed3" stroke-width="3" />
    <text x="54" y="70" font-family="Chango, Rubik, sans-serif" font-size="27" fill="#3a2420">
      {{ name }}
    </text>
    <rect x="112" y="120" width="296" height="88" rx="44" fill="#3a2420" />
    <rect x="206" y="134" width="108" height="60" rx="8" fill="#7a5145" />
    <path d="M206 134h34a90 90 0 0 1 0 60h-34z" fill="#25140f" />
    <path d="M314 134h-14a90 90 0 0 0 0 60h14z" fill="#25140f" />
    <g v-for="x in [160, 360]" :key="x" class="reel">
      <circle :cx="x" cy="164" r="30" fill="#fdeed3" />
      <circle :cx="x" cy="164" r="17" fill="#3a2420" />
      <rect
        v-for="i in 6"
        :key="i"
        :x="x - 3"
        y="145"
        width="6"
        height="9"
        fill="#fdeed3"
        :transform="`rotate(${i * 60} ${x} 164)`"
      />
    </g>
    <path d="M120 294l16-46h248l16 46z" fill="#2a1814" />
  </svg>
</template>

<style scoped>
svg {
  display: block;
  width: 100%;
  height: auto;
}
.reel {
  transform-box: fill-box;
  transform-origin: center;
}
.turning .reel {
  animation: turn 3.2s linear infinite;
}
@keyframes turn {
  to {
    transform: rotate(360deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .turning .reel {
    animation: none;
  }
}
</style>
