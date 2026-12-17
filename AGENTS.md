# bwm release guide

## Before releasing

Release only when the user asks for a release. The npm package is `bwm`, the GitHub repository is `bwmjs/bwmjs`, and the release branch is `main`.

1. Sync with `origin/main` and inspect the changes going into the release. Choose the next semantic version unless the user supplied one. Use a bare version such as `1.0.2` as the tag name. Check `npm view bwm versions --json` and `git ls-remote --tags origin` for the version and tag.
2. Run `npm ci`, `npm test`, and `npm pack --dry-run`. Commit the release changes and push them to `origin/main`. The release workflow reads the version from the tag and updates both npm manifests when needed.
3. Confirm the target commit is the current tip of `origin/main`. Create an annotated tag on that commit and push that tag.

   ```sh
   git fetch origin main
   version=1.0.2
   git tag -a "$version" origin/main -m "Release $version"
   git push origin "refs/tags/$version"
   ```

## Verify publication

The [release workflow](.github/workflows/publish.yml) tests the package, publishes it with npm Trusted Publishing, commits any version changes to `main`, and creates a GitHub Release. npm's Trusted Publisher for `bwm` must grant `npm publish` to owner `bwmjs`, repository `bwmjs`, workflow `publish.yml`, with the environment field left blank. [npm setup instructions](https://docs.npmjs.com/trusted-publishers/)

Watch the Release job in [GitHub Actions](https://github.com/bwmjs/bwmjs/actions/workflows/publish.yml). Confirm that the version is available with `npm view "bwm@$version" version` and that [GitHub Releases](https://github.com/bwmjs/bwmjs/releases) shows the matching tag. Fetch `main` again to pick up any version commit from the workflow.

If a run fails, check its logs and the npm registry before retrying. If npm has the version already, finish the missing GitHub steps using the existing tag. If npm has yet to receive the version and the tag still targets the tip of `main`, fix the prerequisite and rerun the existing workflow. Preserve published versions and existing release tags.
