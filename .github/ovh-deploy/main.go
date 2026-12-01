package main

import (
	"archive/tar"
	"bytes"
	"fmt"
	"io"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"syscall"
)

const (
	siteRoot     = "/var/www/tnr"
	maxBytes     = 32 << 20
	maxEntries   = 4096
	keepReleases = 5
)

var (
	commitID    = regexp.MustCompile("^[0-9a-f]{40}$")
	archivePath = regexp.MustCompile("^[a-zA-Z0-9._/-]+$")
)

func main() {
	command := strings.Fields(os.Getenv("SSH_ORIGINAL_COMMAND"))
	if len(command) != 2 || command[0] != "deploy" || !commitID.MatchString(command[1]) {
		fmt.Fprintln(os.Stderr, "Only deploy <40-character Git commit SHA> is allowed")
		os.Exit(1)
	}
	syscall.Umask(0022)
	if err := deploy(command[1], os.Stdin); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	fmt.Println("Published TNR release", command[1])
}

func deploy(commit string, input io.Reader) error {
	lock, err := os.OpenFile(filepath.Join(siteRoot, ".deploy.lock"), os.O_CREATE|os.O_RDWR, 0600)
	if err != nil {
		return err
	}
	defer lock.Close()
	if err := syscall.Flock(int(lock.Fd()), syscall.LOCK_EX|syscall.LOCK_NB); err != nil {
		return fmt.Errorf("another deployment is in progress: %w", err)
	}

	stage, err := os.MkdirTemp(siteRoot, ".deploy-")
	if err != nil {
		return err
	}
	defer os.RemoveAll(stage)
	content := filepath.Join(stage, "site")
	if err := os.Mkdir(content, 0755); err != nil {
		return err
	}
	if err := extract(content, input); err != nil {
		return err
	}
	if info, err := os.Stat(filepath.Join(content, "index.html")); err != nil || !info.Mode().IsRegular() || info.Size() == 0 {
		return fmt.Errorf("release requires a nonempty index.html")
	}

	releases := filepath.Join(siteRoot, "releases")
	release := filepath.Join(releases, commit)
	switch info, err := os.Lstat(release); {
	case os.IsNotExist(err):
		if err := os.Rename(content, release); err != nil {
			return err
		}
	case err != nil:
		return err
	case !info.IsDir():
		return fmt.Errorf("release path already exists and is not a directory")
	}

	link := filepath.Join(stage, "current")
	if err := os.Symlink(filepath.Join("releases", commit), link); err != nil {
		return err
	}
	if err := os.Rename(link, filepath.Join(siteRoot, "current")); err != nil {
		return err
	}
	if err := prune(releases, commit); err != nil {
		fmt.Fprintln(os.Stderr, "Release is live; could not prune old releases:", err)
	}
	return nil
}

func extract(destination string, input io.Reader) error {
	contents, err := io.ReadAll(io.LimitReader(input, maxBytes+1))
	if err != nil {
		return err
	}
	if len(contents) > maxBytes {
		return fmt.Errorf("archive exceeds %d bytes", maxBytes)
	}
	var end [1024]byte
	if len(contents) < len(end) || len(contents)%512 != 0 || !bytes.Equal(contents[len(contents)-len(end):], end[:]) {
		return fmt.Errorf("incomplete tar archive")
	}
	archive := tar.NewReader(bytes.NewReader(contents))
	for count := 0; ; count++ {
		entry, err := archive.Next()
		if err == io.EOF {
			return nil
		}
		if err != nil {
			return err
		}
		if count >= maxEntries {
			return fmt.Errorf("archive contains too many entries")
		}
		name := strings.TrimSuffix(strings.TrimPrefix(entry.Name, "./"), "/")
		if (name == "" || name == ".") && entry.Typeflag == tar.TypeDir {
			continue
		}
		if !archivePath.MatchString(name) || path.IsAbs(name) || path.Clean(name) != name ||
			name == ".." || strings.HasPrefix(name, "../") || name == "." {
			return fmt.Errorf("invalid archive path %q", entry.Name)
		}
		target := filepath.Join(destination, name)
		switch entry.Typeflag {
		case tar.TypeDir:
			if err := os.MkdirAll(target, 0755); err != nil {
				return err
			}
		case tar.TypeReg:
			if err := os.MkdirAll(filepath.Dir(target), 0755); err != nil {
				return err
			}
			file, err := os.OpenFile(target, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0644)
			if err != nil {
				return err
			}
			_, copyErr := io.Copy(file, archive)
			closeErr := file.Close()
			if copyErr != nil {
				return copyErr
			}
			if closeErr != nil {
				return closeErr
			}
		default:
			return fmt.Errorf("archive entry %q is neither a regular file nor a directory", entry.Name)
		}
	}
}

func prune(releases, current string) error {
	entries, err := os.ReadDir(releases)
	if err != nil {
		return err
	}
	var previous []os.FileInfo
	for _, entry := range entries {
		if !entry.IsDir() || entry.Name() == current || !commitID.MatchString(entry.Name()) {
			continue
		}
		info, err := entry.Info()
		if err != nil {
			return err
		}
		previous = append(previous, info)
	}
	sort.Slice(previous, func(i, j int) bool { return previous[i].ModTime().After(previous[j].ModTime()) })
	for i := keepReleases - 1; i < len(previous); i++ {
		if err := os.RemoveAll(filepath.Join(releases, previous[i].Name())); err != nil {
			return err
		}
	}
	return nil
}
