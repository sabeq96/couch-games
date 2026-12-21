<script setup lang="ts">
import { useTemplateRef } from "vue";
import { ADD_ITEMS } from "../descriptors.ts";
import type { Object3D } from "three";

const emit = defineEmits<{ add: [object: Object3D] }>();
const menu = useTemplateRef<HTMLDetailsElement>("menu");

function add(make: () => Object3D) {
  if (menu.value) {
    menu.value.open = false;
  }
  emit("add", make());
}
</script>

<template>
  <details ref="menu" class="dropdown dropdown-top m-2">
    <summary class="btn btn-sm btn-block">+ Add</summary>
    <ul
      class="menu dropdown-content z-10 max-h-80 w-56 flex-nowrap overflow-auto rounded-box bg-base-100 shadow"
    >
      <li v-for="item in ADD_ITEMS" :key="item.label">
        <a @click="add(item.make)">{{ item.label }}</a>
      </li>
    </ul>
  </details>
</template>
