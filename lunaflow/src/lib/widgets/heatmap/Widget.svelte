<script>
	import Heatmap from '$lib/charts/Heatmap.svelte';
	let { widget } = $props();
</script>

<Heatmap {...widget.data} label="Activity over the last year" />
