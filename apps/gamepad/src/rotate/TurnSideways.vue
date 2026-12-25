<template>
  <div class="flex min-h-dvh flex-col items-center justify-center gap-6 p-6 text-center">
    <svg viewBox="0 0 220 220" class="w-56" aria-hidden="true">
      <g class="turning">
        <rect x="62" y="20" width="96" height="180" rx="22" fill="#3b2418" />
        <rect x="70" y="30" width="80" height="160" rx="12" fill="#f4ead0" />
        <!-- The keys are drawn lying down, so they read right once the phone has turned. -->
        <g transform="rotate(90 110 110)">
          <circle cx="68" cy="110" r="22" fill="#d2a66b" />
          <circle cx="68" cy="110" r="10" fill="#7a4a28" />
          <circle cx="160" cy="122" r="16" fill="#f2c230" />
          <circle cx="135" cy="100" r="12" fill="#a8432f" />
        </g>
      </g>
    </svg>
    <p class="text-3xl font-black">Turn your phone sideways</p>
    <p class="text-lg font-extrabold opacity-70">Nothing happens? Switch off rotation lock.</p>
  </div>
</template>

<style scoped>
.turning {
  transform-origin: 110px 110px;
  animation: turn 2.4s ease-in-out infinite;
}
@keyframes turn {
  0%,
  20% {
    transform: rotate(0deg);
  }
  60%,
  100% {
    transform: rotate(-90deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .turning {
    animation: none;
    transform: rotate(-90deg);
  }
}
</style>
