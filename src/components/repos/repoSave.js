// The API answers 202 when it saved a change of visibility and is still indexing the repository's content for it
export const isRepoSaved = response => [200, 201, 202].includes(response?.status)
