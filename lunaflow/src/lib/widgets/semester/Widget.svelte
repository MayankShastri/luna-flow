<script>
	import SemesterSummary from '$lib/charts/SemesterSummary.svelte';
	let { widget } = $props();
</script>

<SemesterSummary sem={widget.data} link />
