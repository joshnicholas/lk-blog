import { Octokit } from 'octokit';
import { env } from '$env/dynamic/private';

function client() {
	return new Octokit({ auth: env.GITHUB_TOKEN });
}

// Every exported function below takes an optional `target` ({owner, repo}) so
// callers can commit to a different repo (e.g. the scribbles site) with the
// same token, defaulting to this app's own repo.
function resolveTarget(target) {
	return {
		owner: target?.owner ?? env.GITHUB_OWNER,
		repo: target?.repo ?? env.GITHUB_REPO
	};
}

// content: Buffer or string
export async function commitFile(path, content, message, target) {
	const octokit = client();
	const { owner, repo } = resolveTarget(target);

	let sha;
	try {
		const { data } = await octokit.rest.repos.getContent({ owner, repo, path });
		sha = Array.isArray(data) ? undefined : data.sha;
	} catch (err) {
		if (err.status !== 404) throw err;
	}

	const base64 = Buffer.isBuffer(content) ? content.toString('base64') : Buffer.from(content).toString('base64');

	await octokit.rest.repos.createOrUpdateFileContents({
		owner,
		repo,
		path,
		message,
		content: base64,
		sha,
		branch: 'main'
	});
}

// Lists files in a directory (name + download_url), no content
export async function listDirectory(path, target) {
	const octokit = client();
	const { owner, repo } = resolveTarget(target);
	const { data } = await octokit.rest.repos.getContent({ owner, repo, path });
	return Array.isArray(data) ? data : [];
}

export async function getFileContent(path, target) {
	const octokit = client();
	const { owner, repo } = resolveTarget(target);
	try {
		const { data } = await octokit.rest.repos.getContent({ owner, repo, path });
		if (Array.isArray(data) || !data.content) throw new Error(`${path} is not a file`);
		return Buffer.from(data.content, 'base64').toString('utf-8');
	} catch (err) {
		if (err.status === 404) return null;
		throw err;
	}
}

// Like getFileContent, but returns the raw bytes instead of decoding as
// utf-8 text - required for binary files (images), where text-decoding
// would corrupt the data.
export async function getFileBuffer(path, target) {
	const octokit = client();
	const { owner, repo } = resolveTarget(target);
	const { data } = await octokit.rest.repos.getContent({ owner, repo, path });
	if (Array.isArray(data) || !data.content) throw new Error(`${path} is not a file`);
	return Buffer.from(data.content, 'base64');
}

export async function deleteFile(path, message, target) {
	const octokit = client();
	const { owner, repo } = resolveTarget(target);

	const { data } = await octokit.rest.repos.getContent({ owner, repo, path });
	await octokit.rest.repos.deleteFile({
		owner,
		repo,
		path,
		message,
		sha: data.sha,
		branch: 'main'
	});
}

// Manually fires a workflow_dispatch event, e.g. to kick off a downstream
// site's build/deploy pipeline right away instead of waiting for its cron.
export async function triggerWorkflow(workflowId, ref = 'main', target) {
	const octokit = client();
	const { owner, repo } = resolveTarget(target);
	await octokit.rest.actions.createWorkflowDispatch({
		owner,
		repo,
		workflow_id: workflowId,
		ref
	});
}
