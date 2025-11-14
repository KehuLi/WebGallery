/*  ******* Data types *******
    image: { _id, title, author, url: { mimetype, path }, date }
    comment: { _id, imageId, user, text, date }
    user: { _id, password(salted and hashed) }
********************************/

function handleResponse(res) {
  if (![200, 201, 204].includes(res.status)) {
    return res.text().then((text) => {
      throw new Error(`${text} (status: ${res.status})`);
    });
  }
  // Some endpoints may return no content (204)
  if (res.status === 204) return {};
  return res.json();
}

function clearError() {
  const error_box = document.querySelector("#error_box");
  if (!error_box) return;
  error_box.innerHTML = "";
  error_box.style.visibility = "hidden";
}

// Auth APIs
export function signUp({ username, password }, fail, success) {
  clearError();
  fetch("/api/signUp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  })
    .then(handleResponse)
    .then(success)
    .catch(fail);
}

export function signIn({ username, password }, fail, success) {
  clearError();
  fetch("/api/signIn", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  })
    .then(handleResponse)
    .then(success)
    .catch(fail);
}

export function signOut(fail, success) {
  clearError();
  fetch("/api/signOut", {
    method: "POST",
  })
    .then(handleResponse)
    .then(success)
    .catch(fail);
}

// Get all galleries (users)
// Get paginated galleries
export function getGalleries(pageIndex = 0, limit = 10, success, fail) {
  clearError();
  fetch(`/api/galleries?page=${pageIndex}&limit=${limit}`)
    .then(handleResponse)
    .then((responseData) => success(responseData))
    .catch((err) => fail(err));
}

export function getCurrentUser(success, fail) {
  clearError();
  fetch("/api/me")
    .then((res) => res.json())
    .then((data) => success(data.username))
    .catch((err) => fail && fail(err));
}

export function addImage(content, fail, success) {
  clearError();
  const formData = new FormData();
  formData.append("imageTitle", content.imageTitle);
  formData.append("file", content.file);
  formData.append("date", content.date);
  fetch(`/api/gallery/${content.username}/images`, {
    method: "POST",
    body: formData,
  })
    .then(handleResponse)
    .then(success)
    .catch(fail);
}

export function addComment(content, fail, success) {
  clearError();
  fetch(`/api/images/${content.imageId}/comments/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // only send the text; server assigns user and date from session
    body: JSON.stringify({ text: content.text }),
  })
    .then(handleResponse)
    .then(success)
    .catch(fail);
}

// so to get an image, you need to fetch from `/api/images/:imageId` (ex. in html: <img src="/api/images/${img._id} />)
// ? 是用来加parameters的
// ex. api/gallery/${username}/images?imageIndex=0&limit=1
// api/gallery/${username}/images 是 api to get all images for a user
// imageIndex 和 limit 是传给后端的参数

export function getImages(username, imageIndex = 0, success, fail) {
  clearError();
  fetch(`/api/gallery/${username}/images?imageIndex=${imageIndex}&limit=1`)
    .then(handleResponse)
    .then((data) => success(data))
    .catch((err) => fail({ error: err }));
}

export function getComments(imageId, page = 0, success, fail) {
  clearError();
  fetch(`/api/images/${imageId}/comments/?page=${page}&limit=10`)
    .then(handleResponse)
    .then((data) => success(data))
    .catch((err) => fail);
}

// from frontend, function looks like: deleteImage(imageId, onError, function() {...});
export function deleteImage(imageId, fail, success) {
  clearError();
  fetch(`/api/images/${imageId}/`, {
    method: "DELETE",
  })
    .then(handleResponse)
    .then(success)
    .catch(fail);
}

// from frontend, function looks like: deleteComment(comment._id, onError, renderComments(imageId, page)){...});
export function deleteComment(commentId, fail, success) {
  clearError();
  fetch(`/api/comments/${commentId}/`, {
    method: "DELETE",
  })
    .then(handleResponse)
    .then(success)
    .catch(fail);
}
