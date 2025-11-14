/*  ******* Data types *******
    image: { _id, title, author, url: { mimetype, path }, date }
    comment: { _id, imageId, user, content, date }
    user: { _id, password(salted and hashed) }
********************************/

import {
  addComment,
  addImage,
  deleteComment,
  deleteImage,
  getComments,
  getGalleries,
  getImages,
  signIn,
  signOut,
  signUp,
  getCurrentUser,
} from "./api.mjs";

function onError(err) {
  console.error("[error]", err);
  const error_box = document.querySelector("#error_box");
  error_box.innerHTML = err.message;
  error_box.style.visibility = "visible";
}

// global variables
let currentImageIndex = 0;
let currentCommentPageIndex = 0;
let currentGalleryUserId = null;
let currentUser = null;
let currentGalleryPageIndex = 0;
const GALLERY_PAGE_SIZE = 10;

function displayImage(currentImageIndex) {
  if (!currentGalleryUserId) return;
  getImages(currentGalleryUserId, currentImageIndex, function (response) {
    // image: { _id, title, author, url: { mimetype, path }, date }
      // If the current signed-in user is the gallery owner, show add form toggle
      document.getElementById('galleryListSection').innerHTML = "";
      const commentSection = document.getElementById('commentSection');
      const toggleBtn = document.getElementById("toggleAddFormBtn");
      const addForm = document.getElementById("addImageForm");
      if (currentUser && currentUser === currentGalleryUserId) { // is owner
        if (commentSection) commentSection.hidden = false; // show comment section
        if (toggleBtn) toggleBtn.hidden = false; // show toggleAddFormBtn
        if (addForm) addForm.hidden = true; // keep hidden until toggled
      } else { // not owner
        if (toggleBtn) toggleBtn.hidden = true; 
        if (addForm) addForm.hidden = true;
      }
      document.getElementById('backToLobbyBtn').hidden = false;

      const img = response.images && response.images[0];
      const author_info = response.author_info;
      const totalImageIndex = response.totalImageIndex;
      const imageDom = document.getElementById("gallery");
      document.getElementById('commentSection').innerHTML = `
          <!-- Comment Form -->
          <h2>Comments</h2>
          <form id="addCommentForm">
            <input
              id="commentText"
              type="text"
              name="comment_text"
              placeholder="Comment..."
              required
            />
            <button type="submit">Post</button>
          </form>

          <!-- Comment List Display -->
          <div id="commentList"></div>

          <!-- Page Navigation -->
          <div id="pageNavigation" class="page-navigation">
          </div>
        `;
      document.getElementById("addCommentForm").addEventListener("submit", function (e) {
        e.preventDefault();
        submitCommentForm(e);
      });
      if (!img || response.images.length === 0) {
        imageDom.innerHTML = "";
        document.getElementById('commentSection').hidden = true; // hide comment section if no image
        
        if (currentImageIndex !== 0) {
          currentImageIndex = 0;
          displayImage(currentImageIndex); // go back to first image if index out of range
          return;
        }
        if (currentImageIndex === 0) {
          imageDom.innerHTML = `<div id="noImage" class="no-image">No images found in this gallery.</div>`;
        }
        return;
      }

      // display individual's gallery section:
      imageDom.innerHTML = `
        <div id="slideshow-container" class="slideshow-container">
          <button id="prevImageBtn" class="btn nav-btn prev" title="Previous image"></button>
          <div class="slideshow">
            <img id="currentImage" key="${img._id}" src="/api/images/${img._id}" alt="" />
            <div id="meta" class="meta">
            <div id="currentImageTitle" class="title">${img.title || ""}</div>
            <div id="currentImageAuthor" class="author">${author_info.username || ""}</div>
            </div>
          </div>
          <button id="nextImageBtn" class="btn nav-btn next" title="Next image"></button>
        </div>
        <button id="deleteImageBtn" class="btn nav-btn delete" title="Delete image" hidden></button>
        `;
      renderComments(img._id, 0); // render comments for this image

      document
        .getElementById("prevImageBtn")
        .addEventListener("click", function (e) {
          e.preventDefault();
          // if at first image
          if (currentImageIndex === 0) {
            currentImageIndex = totalImageIndex; // loop: go to last image
            displayImage(currentImageIndex);
            return;
          }
          currentImageIndex = Math.max(0, currentImageIndex - 1);

          displayImage(currentImageIndex);
        });

      document
        .getElementById("nextImageBtn")
        .addEventListener("click", function (e) {
          e.preventDefault();
          currentImageIndex = currentImageIndex + 1;

          displayImage(currentImageIndex);
        });

      const deleteBtn = document.getElementById("deleteImageBtn");
      if (deleteBtn) {
        if (currentUser && currentUser === currentGalleryUserId) {
          deleteBtn.hidden = false;
          deleteBtn.addEventListener("click", function (e) {
            e.preventDefault();
            deleteImageCallBackHandler();
          });
        }
      }
    }, onError
  );
}

function renderComments(imageId, page) {
  // api: export function getComments(imageId, page = 0, success, fail)
  getComments( imageId, page, (response) => {
      // show comment section
      document.getElementById('commentSection').hidden = false;
      // take comment from backend response, data: { comments: [], page, totalPages }
      const comments = response.comments || [];
      const pageIndex = response.page ?? 0;
      const totalPages = response.totalPages ?? 0;
      currentCommentPageIndex = pageIndex;
      const commentListDom = document.getElementById("commentList");

      // add each comment to dom
      commentListDom.innerHTML = ""; // clear previous comments

      comments.forEach(function (comment) {
        const element = document.createElement("div");
        element.id = comment._id;
        element.className = "comment";
        element.innerHTML = `
        <div class="comment-head">
          <div class="comment-username">${comment.username}</div>
          <div class="comment-date">${comment.date}</div>
          <button class="comment-delete btn nav-btn delete"></button>
        </div>
        <div class="comment-text">${comment.text}</div>
      `;
        // not comment owner nor gallery owner: hide delete button
        if (currentUser !== comment.username && currentUser !== currentGalleryUserId ) {
          element.querySelector(".comment-delete").style.display = "none";
        }
        element
          .querySelector(".comment-delete")
          .addEventListener("click", function (e) {
            e.preventDefault();
            deleteComment(comment._id, onError, function () {
              renderComments(imageId, pageIndex); // refresh once backend confirms deletion
            }); // api: delete comment from db
          });

        commentListDom.appendChild(element);
      });
      const commentPage = document.getElementById("pageNavigation");
      const displayPage = totalPages === 0 ? 0 : pageIndex + 1;
      commentPage.innerHTML = `
      <button id="newerCommentsBtn" class="btn pager newer" title="Newer Comments"></button>
      <span id="commentsPage" class="page-indicator">${displayPage === 0 ? 1 : displayPage} / ${totalPages === 0 ? 1 : totalPages}</span>
      <button id="olderCommentsBtn" class="btn pager older" title="Older Comments"></button>
    `;
      const newerBtn = document.querySelector("#newerCommentsBtn");
      const olderBtn = document.querySelector("#olderCommentsBtn");
      newerBtn.disabled = pageIndex <= 0;
      olderBtn.disabled = totalPages === 0 || pageIndex >= totalPages - 1;

      newerBtn.addEventListener("click", function (e) {
        e.preventDefault();
        if (pageIndex > 0) {
          currentCommentPageIndex = pageIndex - 1;
          renderComments(imageId, currentCommentPageIndex);
        }
      });
      olderBtn.addEventListener("click", function (e) {
        e.preventDefault();
        if (totalPages !== 0 && pageIndex < totalPages - 1) {
          currentCommentPageIndex = pageIndex + 1;
          renderComments(imageId, currentCommentPageIndex);
        }
      });
    },
    onError
  );
}

function submitImageForm(e) {
  // e: submit event
  const title =
    e.target.image_title.value;
  const file =
    (e.target.image_file && e.target.image_file.files[0]);
  if (!file) return alert("Please select an image file.");
  const date = Date.now();
  const content = {
    imageTitle: title,
    username: currentGalleryUserId,
    file: file,
    date,
  };

  addImage(content, onError, function () {
    currentCommentPageIndex = 0;
    displayImage(currentImageIndex); // refresh to show newly added image
  });

  e.target.image_title.value = ""; // reset form inputs
  e.target.image_file.value = "";
  toggleForm(true); // close form ( change hidden to true )
}

function submitCommentForm(e) {
  e.preventDefault();
  // server will use session username; only send text
  const text =
    e.target.comment_text.value ||
    document.getElementById("commentText")?.value;
  const imageId = document.getElementById("currentImage").getAttribute("key");

  if (!imageId) {
    alert("Please add an image before adding a comment.");
    return;
  }
  if (!text) {
    alert("Please fill in all fields.");
    return;
  }
  const date = Date.now();
  let content = {
    text: text,
    imageId: imageId,
  };

  addComment(content, onError, function () {
    const userInput = document.getElementById("commentUser");
    if (userInput) userInput.value = "";

    e.target.comment_text.value = "";

    // reset to first page so user can see the latest comment at top
    currentCommentPageIndex = 0;
    renderComments(imageId, currentCommentPageIndex);
  }); // api
}

// toggle addImageForm visibility
function toggleForm() {
  const form = document.getElementById("addImageForm");
  if (!form) {
    console.warn("toggleForm called but no addImageForm present");
    return;
  }
  const toggleStatus = form.hidden;
  form.hidden = !toggleStatus;
}

// on success used in callback function for delete image
function deleteImageCallBackHandler() {
  const imageId = document.getElementById("currentImage").getAttribute("key");
  deleteImage(imageId, onError, function (data) {
    displayImage(currentImageIndex);
  });
}

const toggleBtn = document.getElementById("toggleAddFormBtn");
const addImageFormEl = document.getElementById("addImageForm");
if (toggleBtn) {
  // hidden by default; will be shown when owner views their gallery
  toggleBtn.hidden = true;
  if (addImageFormEl) {
    toggleBtn.addEventListener("click", function (e) {
      e.preventDefault();
      toggleForm();
    });
  }
}

// add image form submit listener
if (addImageFormEl) {
  addImageFormEl.addEventListener("submit", function (e) {
    e.preventDefault();
    submitImageForm(e);
  });
}

function refresh() {
  // On load, check current user status
  // If not signed in -> back to Auth page
  // Otherwise -> go to main lobby
  getCurrentUser( function(user) {
      if (!user) {
        showAuth();
      } else {
        currentUser = user.username; // what it looks like: {username : username}
        showGalleries();
      }
    },
    (err) => {
      console.error("getCurrentUser failed", err);
      showAuth();
    }
  );
};

// *************** UI state management **************
// UI state when going to auth section
function showAuth() {
  document.getElementById("authSection").hidden = false;
  document.getElementById("galleryListSection").hidden = true;
  document.getElementById("gallery").hidden = true;
  document.getElementById('commentSection').hidden = true; // hide comment section
  document.getElementById("signOutBtn").hidden = true; // hide sign out button
  document.getElementById("toggleAddFormBtn").hidden = true; // 删除不需要的按钮
  document.getElementById("addImageForm").hidden = true; //删除不需要的表单
  document.getElementById("backToLobbyBtn").hidden = true; // 删除不需要的按钮
  document.getElementById('gallery').innerHTML = ""; // 删除gallery section
  document.getElementById('commentSection').innerHTML = "";
  document.getElementById("galleryListSection").innerHTML = "";
}

// UI state when going to main lobby
function showGalleries() {
  document.getElementById("authSection").hidden = true;
  document.getElementById("gallery").hidden = true;
  document.getElementById("gallery").innerHTML = "";
  document.getElementById("galleryListSection").hidden = false;
  document.getElementById("signOutBtn").hidden = false;
  document.getElementById('commentSection').hidden = true;
  document.getElementById("toggleAddFormBtn").hidden = true;
  document.getElementById("addImageForm").hidden = true;
  document.getElementById('backToLobbyBtn').hidden = true;
  document.getElementById('commentSection').innerHTML = "";

  currentGalleryUserId = null;
  currentImageIndex = 0;
  currentGalleryPageIndex = 0;
  loadGalleryList(currentGalleryPageIndex);
}

// Main lobby: load paginated users' galleries
function loadGalleryList(pageIndex = 0) {
  // gallery lobby
  getGalleries(pageIndex, GALLERY_PAGE_SIZE, function (responseData) {
    document.getElementById("galleryListSection").innerHTML = `
    <h2>Galleries</h2>
    <ul id="galleryList"></ul>
    <div id="galleryPageNavigation" class="page-navigation"></div>
    `;
    document.getElementById("gallery").innerHTML = "";
    const galleries = responseData.galleries || [];
    const list = document.getElementById("galleryList");
    list.innerHTML = "";
    galleries.forEach((gallery) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.textContent = `${gallery.username}'s gallery`;
      btn.className = "btn gallery-entry";
      btn.addEventListener("click", function (e) {
        currentGalleryUserId = gallery.username;
        currentImageIndex = 0;
        document.getElementById("galleryListSection").hidden = true;
        document.getElementById("gallery").hidden = false;

        displayImage(currentImageIndex);
      });
      li.appendChild(btn);
      list.appendChild(li);
    });

    // Pagination controls
    const nav = document.getElementById("galleryPageNavigation");
    if (nav) {
      nav.innerHTML = `
        <button id="prevGalleryPageBtn" class="btn pager newer" title="Previous Gallery Page"></button>
        <span id="galleryPageIndicator" class="page-indicator">${responseData.pageIndex === 0 ? 1 : responseData.pageIndex + 1} / ${responseData.totalPages === 0 ? 1 : responseData.totalPages}</span>
        <button id="nextGalleryPageBtn" class="btn pager older" title="Next Gallery Page"></button>
      `;
      const prevBtn = document.getElementById("prevGalleryPageBtn");
      const nextBtn = document.getElementById("nextGalleryPageBtn");
      prevBtn.disabled = responseData.page <= 0;
      nextBtn.disabled = responseData.page >= responseData.totalPages - 1;
      prevBtn.onclick = function () {
        if (responseData.pageIndex > 0) {
          currentGalleryPageIndex = responseData.pageIndex - 1;
          loadGalleryList(currentGalleryPageIndex);
        }
      };
      nextBtn.onclick = function () {
        if (responseData.pageIndex < responseData.totalPages - 1) {
          currentGalleryPageIndex = responseData.pageIndex + 1;
          loadGalleryList(currentGalleryPageIndex);
        }
      };
    }
  }, onError);
}

// *************** Event Listeners **************
document.getElementById("signInForm").addEventListener("submit", function (e) {
  e.preventDefault();
  const username = document.getElementById("signInUsername").value;
  const password = document.getElementById("signInPassword").value;
  signIn({ username, password }, onError, function (responseData) {
      currentUser = responseData.username;
      showGalleries();
  });
});

document.getElementById("signUpForm").addEventListener("submit", function (e) {
  e.preventDefault();
  const username = document.getElementById("signUpUsername").value;
  const password = document.getElementById("signUpPassword").value;
  signUp({ username, password }, onError, function (responseData) {

      currentUser = responseData.username;
      showGalleries();
  });
});

document.getElementById("signOutBtn").addEventListener("click", function (e) {
  e.preventDefault();
  signOut(onError, function () {
    currentUser = null;
    currentGalleryUserId = null;
    showAuth();
  });
});

document.getElementById("backToLobbyBtn").addEventListener("click", function (e) {
  e.preventDefault();
  showGalleries();
});

// ********  On load  ********
refresh();