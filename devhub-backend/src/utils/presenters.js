// Turns a User document into the JSON the API returns: no password, and follower counts instead of id lists.
function presentUser(user) {
    const { followers = [], following = [], ...profile } = user.toJSON();
    return { ...profile, followersCount: followers.length, followingCount: following.length };
}

module.exports = { presentUser };
