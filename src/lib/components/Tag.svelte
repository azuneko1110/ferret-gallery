<script lang="ts">
  export let tag: string;
  export let size: 'sm' | 'md' = 'md';
  export let variant: 'default' | 'accent' = 'default';
</script>

<span
  class="inline-flex items-center rounded-full font-medium transition-colors duration-200
    {size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm'}
    {variant === 'accent' ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600'}"
>
  {tag}
</span>
